"""Mapping tests run anywhere. DB tests need DATABASE_URL pointing at a scratch Postgres database."""
import os
from datetime import datetime, timezone

import psycopg
import pytest

from pm_ingest.pipeline import event_row, load_catalog, map_outcomes, poll_id_for, poll_once, ticker_month

CATALOG = load_catalog()
SERIES = {s["id"]: s for s in CATALOG["series"]}
NOW = datetime(2026, 12, 2, 1, 0, 30, tzinfo=timezone.utc)


def mkt(ticker, sub, bid, ask, bs, as_, strike=None, rules="rules v1", close="2026-12-09T18:59:00Z"):
    m = {"ticker": ticker, "yes_sub_title": sub, "yes_bid_dollars": bid, "yes_ask_dollars": ask,
         "yes_bid_size_fp": bs, "yes_ask_size_fp": as_, "last_price_dollars": bid,
         "volume_24h_fp": "10", "open_interest_fp": "100", "rules_primary": rules,
         "rules_secondary": "", "close_time": close}
    if strike is not None:
        m["floor_strike"] = strike
    return m


def fed_event(ticker="KXFEDDECISION-26DEC", rules="rules v1"):
    return {"event_ticker": ticker, "markets": [
        mkt(f"{ticker}-C26", "Cut >25bps", "0.00", "0.01", "0", "1000", rules=rules),
        mkt(f"{ticker}-C25", "Cut 25bps", "0.00", "0.01", "0", "1000", rules=rules),
        mkt(f"{ticker}-H0", "Fed maintains rate", "0.04", "0.05", "21962", "296076", rules=rules),
        mkt(f"{ticker}-H25", "Hike 25bps", "0.93", "0.94", "396375", "176896", rules=rules),
        mkt(f"{ticker}-H26", "Hike >25bps", "0.02", "0.03", "467086", "105686", rules=rules),
        mkt(f"{ticker}-X99", "Something new", "0.5", "0.5", "1", "1", rules=rules),  # unmapped
    ]}


def cpi_event():
    t = "KXCPIYOY-26NOV"
    return {"event_ticker": t, "markets": [
        mkt(f"{t}-T3.7", "Above 3.7%", "0.22", "0.23", "1552", "627", strike=3.7, close="2026-12-10T13:29:00Z"),
        mkt(f"{t}-T3.6", "Above 3.6%", "0.71", "0.72", "518", "4154", strike=3.6, close="2026-12-10T13:29:00Z"),
    ]}


def test_ticker_month():
    assert ticker_month("KXCPIYOY-26NOV") == (2026, 11)
    assert ticker_month("KXFEDDECISION-28JAN") == (2028, 1)


def test_exclusive_mapping_skips_unknown_markets_and_orders_outcomes():
    keys = [om.key for om, _ in map_outcomes(SERIES["fomc"], fed_event())]
    assert keys == ["cut_gt25", "cut_25", "hold", "hike_25", "hike_gt25"]


def test_threshold_mapping_sorted_ascending():
    keys = [om.key for om, _ in map_outcomes(SERIES["cpi"], cpi_event())]
    assert keys == ["above_3.6", "above_3.7"]


def test_event_row_uses_reviewed_calendar_and_approval():
    ev = event_row(SERIES["cpi"], cpi_event(), CATALOG)
    assert ev["slug"] == "cpi-november-2026" and ev["title"] == "CPI inflation for November 2026"
    assert ev["calendar_reviewed"] and ev["scheduled_at"].isoformat() == "2026-12-10T13:30:00+00:00"
    assert ev["approved"]


def test_event_row_falls_back_to_close_time_when_unreviewed():
    ev = event_row(SERIES["fomc"], fed_event("KXFEDDECISION-27MAR"), CATALOG)
    assert not ev["calendar_reviewed"] and not ev["approved"]
    assert ev["slug"] == "fed-decision-march-2027"


def test_poll_id_buckets():
    assert poll_id_for(NOW, 120) == "20261202T010000Z"


# ------------------------------------------------------------------ database tests

DB = os.environ.get("DATABASE_URL")
pytestmark_db = pytest.mark.skipif(not DB, reason="DATABASE_URL not set")


class FakeClient:
    def __init__(self, events_by_series):
        self.events_by_series = events_by_series

    def open_events(self, series_ticker):
        return self.events_by_series.get(series_ticker, [])


@pytest.fixture
def conn():
    from pathlib import Path
    c = psycopg.connect(DB, autocommit=True)
    c.execute("DROP SCHEMA IF EXISTS test_pm CASCADE; CREATE SCHEMA test_pm; SET search_path TO test_pm, public")
    c.execute((Path(__file__).resolve().parents[2] / "db" / "schema.sql").read_text())
    yield c
    c.execute("DROP SCHEMA test_pm CASCADE")
    c.close()


def small_catalog():
    return {**CATALOG, "series": [SERIES["fomc"], SERIES["cpi"]]}


@pytestmark_db
def test_poll_publishes_only_passing_outcomes_with_lineage(conn):
    client = FakeClient({"KXFEDDECISION": [fed_event()], "KXCPIYOY": [cpi_event()]})
    poll_once(conn, client, small_catalog(), now=NOW)
    rows = dict(conn.execute("""SELECT outcome_key, coalesce(value::text, unavailable_reason)
                                FROM probability_snapshots WHERE event_id='fomc-26dec'""").fetchall())
    assert rows == {"cut_gt25": "no_bid", "cut_25": "no_bid", "hold": "0.0450",
                    "hike_25": "0.9350", "hike_gt25": "0.0250"}
    # every published value traces to a stored quote with the same midpoint
    v = conn.execute("""SELECT p.value, (q.yes_bid + q.yes_ask)/2 FROM probability_snapshots p
                        JOIN quote_snapshots q ON q.id = p.quote_snapshot_ids[1]
                        WHERE p.event_id='fomc-26dec' AND p.outcome_key='hike_25'""").fetchone()
    assert v[0] == v[1]
    ds = conn.execute("SELECT complete, outcomes_available FROM distribution_snapshots WHERE event_id='fomc-26dec'").fetchone()
    assert ds == (False, 3)


@pytestmark_db
def test_poll_is_idempotent_within_a_bucket(conn):
    client = FakeClient({"KXFEDDECISION": [fed_event()], "KXCPIYOY": [cpi_event()]})
    poll_once(conn, client, small_catalog(), now=NOW)
    poll_once(conn, client, small_catalog(), now=NOW)
    assert conn.execute("SELECT count(*) FROM probability_snapshots WHERE event_id='fomc-26dec'").fetchone()[0] == 5


@pytestmark_db
def test_unapproved_events_store_quotes_but_publish_nothing(conn):
    client = FakeClient({"KXFEDDECISION": [fed_event("KXFEDDECISION-27MAR")]})
    poll_once(conn, client, small_catalog(), now=NOW)
    assert conn.execute("SELECT count(*) FROM quote_snapshots").fetchone()[0] == 5
    assert conn.execute("SELECT count(*) FROM probability_snapshots").fetchone()[0] == 0


@pytestmark_db
def test_rules_change_revokes_approval(conn):
    poll_once(conn, FakeClient({"KXFEDDECISION": [fed_event()]}), small_catalog(), now=NOW)
    later = NOW.replace(minute=10)
    poll_once(conn, FakeClient({"KXFEDDECISION": [fed_event(rules="rules v2")]}), small_catalog(), now=later)
    pending = conn.execute("""SELECT count(*) FROM source_contracts
                              WHERE approval_status='pending' AND rules_changed_at IS NOT NULL""").fetchone()[0]
    assert pending == 5
    n_later = conn.execute("SELECT count(*) FROM probability_snapshots WHERE effective_at=%s", (later,)).fetchone()[0]
    assert n_later == 0
