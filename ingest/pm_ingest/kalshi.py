"""Minimal read-only Kalshi trade-api v2 client (public market data, no auth)."""
from __future__ import annotations

import json
import time
import urllib.parse
import urllib.request
from decimal import Decimal

BASE = "https://api.elections.kalshi.com/trade-api/v2"
USER_AGENT = "probability-search-engine/0.1"


class KalshiClient:
    def __init__(self, base: str = BASE, timeout: float = 20.0, retries: int = 3):
        self.base = base
        self.timeout = timeout
        self.retries = retries

    def _get(self, path: str, params: dict | None = None) -> dict:
        url = f"{self.base}{path}"
        if params:
            url += "?" + urllib.parse.urlencode(params)
        req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT, "Accept": "application/json"})
        last: Exception | None = None
        for attempt in range(self.retries):
            try:
                with urllib.request.urlopen(req, timeout=self.timeout) as r:
                    return json.load(r)
            except Exception as e:  # network errors and 5xx: back off and retry
                last = e
                time.sleep(2 ** attempt)
        raise RuntimeError(f"Kalshi GET {path} failed: {last}")

    def open_events(self, series_ticker: str) -> list[dict]:
        """Open events in a series, each with its nested markets."""
        d = self._get("/events", {"series_ticker": series_ticker, "status": "open",
                                  "with_nested_markets": "true", "limit": 50})
        return d.get("events", [])

    def event(self, event_ticker: str) -> dict:
        d = self._get(f"/events/{event_ticker}", {"with_nested_markets": "true"})
        ev = d["event"]
        if "markets" not in ev:
            ev["markets"] = d.get("markets", [])
        return ev


def dec(v) -> Decimal | None:
    if v is None or v == "":
        return None
    return Decimal(str(v))


def top_of_book(m: dict) -> dict:
    """Normalize a Kalshi market's top of book. YES ask is the venue's derived 1 - best NO bid,
    and its size is the NO bid size (verified against /orderbook on 2026-12-02)."""
    return {
        "yes_bid": dec(m.get("yes_bid_dollars")),
        "yes_ask": dec(m.get("yes_ask_dollars")),
        "bid_size": dec(m.get("yes_bid_size_fp")) or Decimal("0"),
        "ask_size": dec(m.get("yes_ask_size_fp")) or Decimal("0"),
        "last_price": dec(m.get("last_price_dollars")),
        "volume_24h": dec(m.get("volume_24h_fp")),
        "open_interest": dec(m.get("open_interest_fp")),
    }


def market_url(series_ticker: str, event_ticker: str) -> str:
    return f"https://kalshi.com/markets/{series_ticker.lower()}/{event_ticker.lower()}"
