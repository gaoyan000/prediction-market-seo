from datetime import datetime, timedelta, timezone
from decimal import Decimal as D

from pm_ingest.gates import OutcomeEstimate, Quote, check_quote, distribution_status

NOW = datetime(2026, 12, 2, 1, 0, tzinfo=timezone.utc)


def q(bid, ask, bs=500, as_=500, age=0):
    return Quote(None if bid is None else D(bid), None if ask is None else D(ask), D(bs), D(as_),
                 NOW - timedelta(seconds=age))


def test_passing_quote_returns_midpoint():
    g = check_quote(q("0.93", "0.94"), NOW)
    assert g.passes and g.midpoint == D("0.9350") and g.reason is None


def test_stale_quote_rejected():
    assert check_quote(q("0.5", "0.51", age=301), NOW).reason == "stale"


def test_zero_size_counts_as_missing_side():
    # Fed "Cut 25bps" on 2026-11-30: bid 0.00 with zero size, ask 0.01
    assert check_quote(q("0.00", "0.01", bs=0), NOW).reason == "no_bid"
    assert check_quote(q("0.99", "1.00", as_=0), NOW).reason == "no_ask"


def test_wide_spread_rejected_at_boundary():
    assert check_quote(q("0.40", "0.50"), NOW).passes            # exactly 10 points passes
    assert check_quote(q("0.40", "0.51"), NOW).reason == "wide_spread"


def test_size_gate_needs_100_on_both_sides():
    # KXU3 "Above 4.0%": 12 contracts bid; "Above 4.1%": 6 contracts offered
    assert check_quote(q("0.74", "0.75", bs=12, as_=924), NOW).reason == "thin_bid"
    assert check_quote(q("0.39", "0.41", bs=323, as_=6), NOW).reason == "thin_ask"
    assert check_quote(q("0.39", "0.41", bs=100, as_=100), NOW).passes


def test_crossed_book_rejected():
    assert check_quote(q("0.60", "0.55"), NOW).reason == "crossed_book"


def est(key, v):
    return OutcomeEstimate(key, None if v is None else D(v), None if v is not None else "no_bid")


def test_exclusive_distribution_incomplete_when_any_outcome_missing():
    s = distribution_status("exclusive", [est("cut", None), est("hold", "0.045"), est("hike", "0.935")])
    assert not s.complete and s.outcomes_available == 2 and "1 of 3" in s.note


def test_exclusive_distribution_sum_tolerance():
    assert distribution_status("exclusive", [est("a", "0.5"), est("b", "0.49")]).complete
    assert not distribution_status("exclusive", [est("a", "0.6"), est("b", "0.49")]).complete


def test_thresholds_must_be_monotonic():
    assert distribution_status("thresholds", [est("a3.6", "0.715"), est("a3.7", "0.225")]).complete
    assert not distribution_status("thresholds", [est("a3.6", "0.2"), est("a3.7", "0.3")]).complete
