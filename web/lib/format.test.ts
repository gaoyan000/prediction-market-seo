import { test } from "node:test";
import assert from "node:assert/strict";
import { headline, parseQuery, pct, signedPts, staleness, formatEventTime, type Outcome } from "./format.ts";

const o = (key: string, label: string, value: number | null, order = 0): Outcome => ({
  key, label, order, value, unavailableReason: value === null ? "no_bid" : null,
  bid: null, ask: null, bidSize: null, askSize: null, change24h: null,
});

test("pct rounds and bounds the tails", () => {
  assert.equal(pct(0.935), "94%");
  assert.equal(pct(0.005), "<1%");
  assert.equal(pct(0.995), ">99%");
  assert.equal(pct(0), "0%");
});

test("signedPts", () => {
  assert.equal(signedPts(1.26), "+1.3 pts");
  assert.equal(signedPts(-0.5), "−0.5 pts");
  assert.equal(signedPts(0.01), "unchanged");
});

test("exclusive headline uses the most likely available outcome and ignores unavailable ones", () => {
  const h = headline("exclusive", "fomc", [o("cut_25", "Cut 25 bp", null), o("hold", "Hold rates", 0.045), o("hike_25", "Hike 25 bp", 0.935)]);
  assert.equal(h, "94% chance: hike 25 bp");
});

test("threshold headline picks the threshold nearest 50%", () => {
  const h = headline("thresholds", "cpi", [o("a36", "Above 3.6%", 0.715), o("a37", "Above 3.7%", 0.225), o("a35", "Above 3.5%", 0.92)]);
  assert.equal(h, "72% chance CPI inflation comes in above 3.6%");
});

test("no headline when nothing passes the gates", () => {
  assert.equal(headline("exclusive", "fomc", [o("a", "A", null)]), null);
});

test("staleness after 15 minutes", () => {
  const now = new Date("2026-12-02T01:00:00Z");
  assert.equal(staleness("2026-12-02T00:50:00Z", now), "fresh");
  assert.equal(staleness("2026-12-02T00:40:00Z", now), "stale");
});

test("event time in Eastern", () => {
  assert.equal(formatEventTime("2026-12-09T19:00:00Z"), "Wed, Dec 9, 2026, 2:00 PM ET");
});

test("parseQuery resolves series and month", () => {
  assert.deepEqual(parseQuery("Will the Fed cut rates at its next meeting?"), { series: "fomc", month: null, year: null, wantsNext: true });
  assert.deepEqual(parseQuery("cpi november 2026"), { series: "cpi", month: 11, year: 2026, wantsNext: false });
  assert.equal(parseQuery("next jobs report").series, "jobs");
  assert.equal(parseQuery("unemployment rate dec").month, 12);
  assert.equal(parseQuery("bitcoin price").series, null);
});
