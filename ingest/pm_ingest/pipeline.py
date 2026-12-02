"""Catalog sync and one poll cycle: Kalshi -> quote_snapshots -> probability_snapshots.

Everything a poll publishes is written in one transaction, keyed by poll_id, so a re-run of the
same poll is a no-op and readers never see half a distribution.
"""
from __future__ import annotations

import json
import re
from dataclasses import dataclass
from datetime import datetime, timezone
from decimal import Decimal
from pathlib import Path

import yaml

from .gates import (METHOD, METHOD_VERSION, GateConfig, OutcomeEstimate, Quote, check_quote,
                    distribution_status)
from .kalshi import KalshiClient, market_url, top_of_book

MONTHS = {m: i for i, m in enumerate(
    ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"], 1)}
MONTH_NAMES = ["", "January", "February", "March", "April", "May", "June", "July", "August",
               "September", "October", "November", "December"]
DEFAULT_CATALOG = Path(__file__).resolve().parents[2] / "catalog" / "catalog.yaml"


def load_catalog(path: Path = DEFAULT_CATALOG) -> dict:
    with open(path) as f:
        return yaml.safe_load(f)


def ticker_month(event_ticker: str) -> tuple[int, int]:
    """'KXCPIYOY-26NOV' -> (2026, 11)."""
    m = re.search(r"-(\d{2})([A-Z]{3})$", event_ticker)
    if not m or m.group(2) not in MONTHS:
        raise ValueError(f"cannot parse month from {event_ticker}")
    return 2000 + int(m.group(1)), MONTHS[m.group(2)]


def threshold_outcome(market: dict) -> tuple[str, str, Decimal] | None:
    """Graded-threshold market -> (key, label, threshold), from its strike or subtitle."""
    strike = market.get("floor_strike")
    sub = market.get("yes_sub_title") or market.get("subtitle") or ""
    if strike is None:
        m = re.search(r"([0-9]+(?:\.[0-9]+)?)\s*%", sub)
        if not m:
            return None
        strike = m.group(1)
    t = Decimal(str(strike)).normalize()
    t_str = f"{t:.1f}"
    return f"above_{t_str}", f"Above {t_str}%", Decimal(t_str)


@dataclass
class OutcomeMap:
    key: str
    label: str
    order: int


def map_outcomes(series: dict, event: dict) -> list[tuple[OutcomeMap, dict]]:
    """Pair each venue market with a catalog outcome. Unknown markets are skipped, not guessed."""
    out: list[tuple[OutcomeMap, dict]] = []
    if series["outcome_structure"] == "exclusive":
        for mk in event["markets"]:
            suffix = mk["ticker"].rsplit("-", 1)[-1]
            spec = series["outcomes"].get(suffix)
            if spec:
                out.append((OutcomeMap(spec["key"], spec["label"], spec["order"]), mk))
    else:
        parsed = []
        for mk in event["markets"]:
            t = threshold_outcome(mk)
            if t:
                parsed.append((t, mk))
        parsed.sort(key=lambda p: p[0][2])
        for i, ((key, label, _), mk) in enumerate(parsed, 1):
            out.append((OutcomeMap(key, label, i), mk))
    out.sort(key=lambda p: p[0].order)
    return out


def parse_ts(s: str | None) -> datetime | None:
    if not s:
        return None
    return datetime.fromisoformat(s.replace("Z", "+00:00"))


def event_row(series: dict, event: dict, catalog: dict) -> dict:
    ticker = event["event_ticker"]
    year, month = ticker_month(ticker)
    fmt = {"month": MONTH_NAMES[month].lower(), "Month": MONTH_NAMES[month], "year": year}
    reviewed = (catalog.get("reviewed_calendar") or {}).get(ticker)
    if reviewed:
        scheduled_at, calendar_reviewed = parse_ts(reviewed["at"]), True
    else:
        closes = [parse_ts(m.get("close_time")) for m in event["markets"] if m.get("close_time")]
        scheduled_at, calendar_reviewed = (min(closes) if closes else None), False
    first = event["markets"][0] if event["markets"] else {}
    return {
        "id": f"{series['id']}-{ticker.rsplit('-', 1)[-1].lower()}",
        "series_id": series["id"],
        "slug": series["event_slug"].format(**fmt),
        "title": series["event_title"].format(**fmt),
        "scheduled_at": scheduled_at,
        "calendar_reviewed": calendar_reviewed,
        "outcome_structure": series["outcome_structure"],
        "resolution_note": first.get("rules_secondary") or None,
        "venue_event_ticker": ticker,
        "approved": ticker in (catalog.get("approved_events") or {}),
    }


# ---------------------------------------------------------------- database writes

def upsert_series(cur, series: dict) -> None:
    cur.execute(
        """INSERT INTO event_series (id, hub_slug, name, hub_title, description,
               settlement_authority, settlement_summary, calendar_url)
           VALUES (%s,%s,%s,%s,%s,%s,%s,%s)
           ON CONFLICT (id) DO UPDATE SET hub_slug=EXCLUDED.hub_slug, name=EXCLUDED.name,
               hub_title=EXCLUDED.hub_title, description=EXCLUDED.description,
               settlement_authority=EXCLUDED.settlement_authority,
               settlement_summary=EXCLUDED.settlement_summary,
               calendar_url=EXCLUDED.calendar_url, updated_at=now()""",
        (series["id"], series["hub_slug"], series["name"], series["hub_title"],
         series["description"].strip(), series["settlement_authority"],
         series.get("settlement_summary", "").strip(), series["calendar_url"]))


def upsert_event(cur, ev: dict, series: dict) -> None:
    status = "scheduled"
    cur.execute(
        """INSERT INTO events (id, series_id, slug, title, scheduled_at, calendar_reviewed, status,
               outcome_structure, resolution_note)
           VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s)
           ON CONFLICT (id) DO UPDATE SET slug=EXCLUDED.slug, title=EXCLUDED.title,
               scheduled_at=EXCLUDED.scheduled_at, calendar_reviewed=EXCLUDED.calendar_reviewed,
               resolution_note=EXCLUDED.resolution_note, updated_at=now()""",
        (ev["id"], ev["series_id"], ev["slug"], ev["title"], ev["scheduled_at"],
         ev["calendar_reviewed"], status, ev["outcome_structure"], ev["resolution_note"]))
    for alias in series.get("aliases", []):
        cur.execute("INSERT INTO event_aliases (event_id, alias) VALUES (%s,%s) ON CONFLICT DO NOTHING",
                    (ev["id"], alias))


def upsert_contract(cur, ev: dict, om: OutcomeMap, mk: dict, series_ticker: str) -> int:
    """Insert or refresh a mapping. If the venue's rules text changed, flag it and drop approval."""
    approval = "approved" if ev["approved"] else "pending"
    cur.execute(
        """SELECT id, rules_primary, rules_secondary, approval_status FROM source_contracts
           WHERE venue='kalshi' AND venue_ticker=%s ORDER BY mapping_version DESC LIMIT 1""",
        (mk["ticker"],))
    row = cur.fetchone()
    rp, rs = mk.get("rules_primary"), mk.get("rules_secondary")
    url = market_url(series_ticker, ev["venue_event_ticker"])
    if row is None:
        cur.execute(
            """INSERT INTO source_contracts (event_id, outcome_key, outcome_label, sort_order, venue,
                   venue_ticker, venue_url, rules_primary, rules_secondary, approval_status)
               VALUES (%s,%s,%s,%s,'kalshi',%s,%s,%s,%s,%s) RETURNING id""",
            (ev["id"], om.key, om.label, om.order, mk["ticker"], url, rp, rs, approval))
        return cur.fetchone()[0]
    cid, old_rp, old_rs, old_status = row
    if (old_rp, old_rs) != (rp, rs) and old_rp is not None:
        # Rules changed at the venue: keep publishing nothing for it until a person re-approves.
        cur.execute("""UPDATE source_contracts SET rules_primary=%s, rules_secondary=%s,
                       rules_changed_at=now(), approval_status='pending', updated_at=now() WHERE id=%s""",
                    (rp, rs, cid))
        return cid
    if old_status != "rejected":
        cur.execute("""UPDATE source_contracts SET outcome_label=%s, sort_order=%s, approval_status=%s,
                       updated_at=now() WHERE id=%s""",
                    (om.label, om.order, approval if not _rules_flagged(cur, cid) else "pending", cid))
    return cid


def _rules_flagged(cur, cid: int) -> bool:
    cur.execute("SELECT rules_changed_at IS NOT NULL FROM source_contracts WHERE id=%s", (cid,))
    return bool(cur.fetchone()[0])


def poll_id_for(now: datetime, interval_s: int) -> str:
    """Idempotency key: one poll per interval bucket."""
    bucket = int(now.timestamp()) // interval_s * interval_s
    return datetime.fromtimestamp(bucket, tz=timezone.utc).strftime("%Y%m%dT%H%M%SZ")


def record_event_poll(cur, ev: dict, mapped: list[tuple[OutcomeMap, dict]], contract_ids: list[int],
                      poll_id: str, now: datetime, cfg: GateConfig) -> dict:
    estimates: list[OutcomeEstimate] = []
    for (om, mk), cid in zip(mapped, contract_ids):
        tob = top_of_book(mk)
        q = Quote(tob["yes_bid"], tob["yes_ask"], tob["bid_size"], tob["ask_size"], now)
        g = check_quote(q, now, cfg)
        cur.execute(
            """INSERT INTO quote_snapshots (contract_id, poll_id, observed_at, source_ts, yes_bid, yes_ask,
                   bid_size, ask_size, last_price, volume_24h, open_interest, passes_gates,
                   rejection_reason, raw)
               VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)
               ON CONFLICT (contract_id, poll_id) DO NOTHING RETURNING id""",
            (cid, poll_id, now, None, tob["yes_bid"], tob["yes_ask"], tob["bid_size"],
             tob["ask_size"], tob["last_price"], tob["volume_24h"], tob["open_interest"],
             g.passes, g.reason, json.dumps(mk)))
        r = cur.fetchone()
        if r is None:   # this poll was already recorded
            return {"event": ev["id"], "skipped": True}
        if not ev["approved"]:
            continue
        estimates.append(OutcomeEstimate(om.key, g.midpoint if g.passes else None,
                                         None if g.passes else g.reason, [r[0]]))
    if not ev["approved"]:
        return {"event": ev["id"], "approved": False, "quotes": len(contract_ids)}
    for e in estimates:
        cur.execute(
            """INSERT INTO probability_snapshots (event_id, outcome_key, poll_id, effective_at, value,
                   unavailable_reason, method, method_version, single_source, quote_snapshot_ids)
               VALUES (%s,%s,%s,%s,%s,%s,%s,%s,true,%s) ON CONFLICT DO NOTHING""",
            (ev["id"], e.outcome_key, poll_id, now, e.value, e.unavailable_reason, METHOD,
             METHOD_VERSION, e.quote_ids))
    ds = distribution_status(ev["outcome_structure"], estimates, cfg)
    cur.execute(
        """INSERT INTO distribution_snapshots (event_id, poll_id, effective_at, complete, outcomes_total,
               outcomes_available, sum_of_values, note) VALUES (%s,%s,%s,%s,%s,%s,%s,%s)
           ON CONFLICT DO NOTHING""",
        (ev["id"], poll_id, now, ds.complete, ds.outcomes_total, ds.outcomes_available,
         ds.sum_of_values, ds.note))
    return {"event": ev["id"], "approved": True, "available": ds.outcomes_available,
            "total": ds.outcomes_total, "complete": ds.complete}


def poll_once(conn, client: KalshiClient | None = None, catalog: dict | None = None,
              now: datetime | None = None, interval_s: int = 120, cfg: GateConfig = GateConfig()) -> list[dict]:
    client = client or KalshiClient()
    catalog = catalog or load_catalog()
    now = now or datetime.now(timezone.utc)
    pid = poll_id_for(now, interval_s)
    results = []
    for series in catalog["series"]:
        events = client.open_events(series["kalshi_series"])   # fetch before opening the transaction
        with conn.transaction():
            with conn.cursor() as cur:
                upsert_series(cur, series)
                for event in events:
                    mapped = map_outcomes(series, event)
                    if not mapped:
                        continue
                    ev = event_row(series, event, catalog)
                    upsert_event(cur, ev, series)
                    cids = [upsert_contract(cur, ev, om, mk, series["kalshi_series"]) for om, mk in mapped]
                    # Approval can be revoked by a rules change: re-read the effective status.
                    cur.execute("SELECT bool_and(approval_status='approved') FROM source_contracts WHERE id = ANY(%s)", (cids,))
                    ev["approved"] = bool(cur.fetchone()[0])
                    results.append(record_event_poll(cur, ev, mapped, cids, pid, now, cfg))
    return results
