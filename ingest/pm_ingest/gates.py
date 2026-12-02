"""Quote quality gates and probability construction (design v1.2, "Canonical events and probabilities").

Pure functions: no I/O, so every published number can be reproduced from stored quotes in tests.
"""
from __future__ import annotations

from dataclasses import dataclass, field
from datetime import datetime, timedelta
from decimal import Decimal

METHOD = "direct_market"
METHOD_VERSION = 1


@dataclass(frozen=True)
class GateConfig:
    max_age: timedelta = timedelta(minutes=5)
    max_spread: Decimal = Decimal("0.10")       # 10 percentage points
    min_size: Decimal = Decimal("100")          # contracts on BOTH best bid and best ask (provisional)
    sum_tolerance: Decimal = Decimal("0.05")    # for exclusive distributions


@dataclass(frozen=True)
class Quote:
    yes_bid: Decimal | None
    yes_ask: Decimal | None
    bid_size: Decimal
    ask_size: Decimal
    observed_at: datetime


@dataclass(frozen=True)
class GateResult:
    passes: bool
    reason: str | None          # machine-readable rejection reason
    midpoint: Decimal | None


def check_quote(q: Quote, now: datetime, cfg: GateConfig = GateConfig()) -> GateResult:
    """Apply the gates to one top-of-book quote. Zero visible size counts as a missing side."""
    if now - q.observed_at > cfg.max_age:
        return GateResult(False, "stale", None)
    if q.yes_bid is None or q.bid_size <= 0:
        return GateResult(False, "no_bid", None)
    if q.yes_ask is None or q.ask_size <= 0:
        return GateResult(False, "no_ask", None)
    if q.yes_ask < q.yes_bid:
        return GateResult(False, "crossed_book", None)
    if q.yes_ask - q.yes_bid > cfg.max_spread:
        return GateResult(False, "wide_spread", None)
    if q.bid_size < cfg.min_size:
        return GateResult(False, "thin_bid", None)
    if q.ask_size < cfg.min_size:
        return GateResult(False, "thin_ask", None)
    mid = (q.yes_bid + q.yes_ask) / 2
    return GateResult(True, None, mid.quantize(Decimal("0.0001")))


REASON_TEXT = {
    "stale": "Quote is older than 5 minutes",
    "no_bid": "No one is bidding on this outcome",
    "no_ask": "No one is offering this outcome",
    "crossed_book": "Bid and ask are crossed",
    "wide_spread": "Bid-ask spread is wider than 10 points",
    "thin_bid": "Fewer than 100 contracts bid",
    "thin_ask": "Fewer than 100 contracts offered",
    "no_quote": "No quote available",
}


@dataclass
class OutcomeEstimate:
    outcome_key: str
    value: Decimal | None
    unavailable_reason: str | None
    quote_ids: list[int] = field(default_factory=list)


@dataclass
class DistributionStatus:
    complete: bool
    outcomes_total: int
    outcomes_available: int
    sum_of_values: Decimal | None
    note: str


def distribution_status(structure: str, estimates: list[OutcomeEstimate],
                        cfg: GateConfig = GateConfig()) -> DistributionStatus:
    """A distribution is complete only when every outcome passes and, for exclusive outcomes,
    the values sum to one within tolerance. Graded thresholds must be non-increasing."""
    total = len(estimates)
    avail = [e for e in estimates if e.value is not None]
    s = sum((e.value for e in avail), Decimal("0")) if avail else None
    if total == 0:
        return DistributionStatus(False, 0, 0, None, "no outcomes")
    if len(avail) < total:
        return DistributionStatus(False, total, len(avail), s,
                                  f"{total - len(avail)} of {total} outcomes unavailable")
    if structure == "exclusive":
        if abs(s - Decimal("1")) > cfg.sum_tolerance:
            return DistributionStatus(False, total, total, s, f"outcomes sum to {s}, outside tolerance")
        return DistributionStatus(True, total, total, s, "all outcomes pass; sum within tolerance")
    # thresholds: P(above x) must not increase with x (estimates are in ascending threshold order)
    vals = [e.value for e in estimates]
    if any(b > a for a, b in zip(vals, vals[1:])):
        return DistributionStatus(False, total, total, None, "thresholds not monotonic")
    return DistributionStatus(True, total, total, None, "all thresholds pass and are monotonic")
