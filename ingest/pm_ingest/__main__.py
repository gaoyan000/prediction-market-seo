"""CLI: python -m pm_ingest {schema|poll|show|clear-rules-flag}"""
from __future__ import annotations

import argparse
import os
import sys
import time
from pathlib import Path

import psycopg

from .kalshi import KalshiClient
from .pipeline import load_catalog, poll_once

SCHEMA = Path(__file__).resolve().parents[2] / "db" / "schema.sql"


def connect():
    url = os.environ.get("DATABASE_URL", "postgresql://pm:pm@localhost:5432/pm")
    return psycopg.connect(url, autocommit=True)


def main(argv=None) -> int:
    p = argparse.ArgumentParser(prog="pm_ingest")
    sub = p.add_subparsers(dest="cmd", required=True)
    sub.add_parser("schema", help="apply db/schema.sql (idempotent)")
    pp = sub.add_parser("poll", help="poll Kalshi once, or forever with --loop")
    pp.add_argument("--loop", type=int, default=0, help="seconds between polls (0 = once)")
    sp = sub.add_parser("show", help="print a Kalshi event's markets and rules, to review before approving")
    sp.add_argument("event_ticker")
    cp = sub.add_parser("clear-rules-flag", help="accept changed venue rules for a contract after review")
    cp.add_argument("venue_ticker")
    a = p.parse_args(argv)

    if a.cmd == "show":
        ev = KalshiClient().event(a.event_ticker)
        print(ev.get("title"), "|", ev.get("event_ticker"))
        for m in ev["markets"]:
            print(f"\n{m['ticker']}  [{m.get('yes_sub_title')}]  closes {m.get('close_time')}")
            print("  ", m.get("rules_primary"))
            if m.get("rules_secondary"):
                print("  ", m["rules_secondary"])
        return 0

    with connect() as conn:
        if a.cmd == "schema":
            conn.execute(SCHEMA.read_text())
            print("schema applied")
            return 0
        if a.cmd == "clear-rules-flag":
            n = conn.execute("UPDATE source_contracts SET rules_changed_at=NULL WHERE venue_ticker=%s",
                             (a.venue_ticker,)).rowcount
            print(f"cleared {n} contract(s); approval follows catalog.yaml on the next poll")
            return 0
        client = KalshiClient()
        while True:
            try:
                for r in poll_once(conn, client, load_catalog(), interval_s=max(a.loop, 60) if a.loop else 60):
                    print(r)
            except Exception as e:  # keep the loop alive; pages render from stored data meanwhile
                print(f"poll failed: {e}", file=sys.stderr)
                if not a.loop:
                    return 1
            if not a.loop:
                return 0
            time.sleep(a.loop)


if __name__ == "__main__":
    sys.exit(main())
