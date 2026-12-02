// Pure presentation logic. No I/O, so it is unit-tested with `npm test`.

export type Outcome = {
  key: string;
  label: string;
  order: number;
  value: number | null;            // 0..1, null when unavailable
  unavailableReason: string | null;
  bid: number | null;
  ask: number | null;
  bidSize: number | null;
  askSize: number | null;
  change24h: number | null;        // percentage points, null when no comparable baseline
  rules?: string | null;           // venue rule text for this outcome's contract
  venueTitle?: string | null;      // venue's own name for the contract, e.g. 'Cut >25bps'
};

export const REASON_TEXT: Record<string, string> = {
  stale: "Quote older than 5 minutes",
  no_bid: "No bids",
  no_ask: "No offers",
  crossed_book: "Bid and ask crossed",
  wide_spread: "Spread wider than 10 points",
  thin_bid: "Fewer than 100 contracts bid",
  thin_ask: "Fewer than 100 contracts offered",
  no_quote: "No quote",
};

export function pct(v: number): string {
  const p = v * 100;
  if (p > 0 && p < 1) return "<1%";
  if (p < 100 && p > 99) return ">99%";
  return `${Math.round(p)}%`;
}

export function signedPts(pts: number): string {
  const r = Math.round(pts * 10) / 10;
  if (r === 0) return "unchanged";
  return `${r > 0 ? "+" : "−"}${Math.abs(r).toFixed(1)} pts`;
}

const ET = "America/New_York";

export function formatEventTime(iso: string | Date): string {
  const d = new Date(iso);
  const date = d.toLocaleDateString("en-US", { timeZone: ET, weekday: "short", month: "short", day: "numeric", year: "numeric" });
  const time = d.toLocaleTimeString("en-US", { timeZone: ET, hour: "numeric", minute: "2-digit" });
  return `${date}, ${time} ET`;
}

export function shortDate(iso: string | Date): string {
  return new Date(iso).toLocaleDateString("en-US", { timeZone: ET, month: "short", day: "numeric" });
}

export function formatObserved(iso: string | Date): string {
  const d = new Date(iso);
  return d.toLocaleString("en-US", { timeZone: ET, month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) + " ET";
}

/** Headline sentence for an event, built only from outcomes that passed the gates. */
export function headline(structure: "exclusive" | "thresholds", seriesId: string, outcomes: Outcome[]): string | null {
  const avail = outcomes.filter((o) => o.value !== null);
  if (avail.length === 0) return null;
  if (structure === "exclusive") {
    const top = avail.reduce((a, b) => ((b.value as number) > (a.value as number) ? b : a));
    return `${pct(top.value as number)} chance: ${top.label.toLowerCase()}`;
  }
  // thresholds: the one nearest a coin flip says the most about where the print will land
  const mid = avail.reduce((a, b) => (Math.abs((b.value as number) - 0.5) < Math.abs((a.value as number) - 0.5) ? b : a));
  const metric = seriesId === "cpi" ? "CPI inflation" : seriesId === "jobs" ? "the unemployment rate" : "the value";
  return `${pct(mid.value as number)} chance ${metric} comes in ${mid.label.toLowerCase()}`;
}

/** Freshness of the latest poll as seen by the page. */
export function staleness(effectiveAt: string | Date, now: Date = new Date()): "fresh" | "stale" {
  return now.getTime() - new Date(effectiveAt).getTime() > 15 * 60 * 1000 ? "stale" : "fresh";
}

// ----------------------------------------------------------------- search parsing

export const MONTH_NAMES = ["", "January", "February", "March", "April", "May", "June", "July",
  "August", "September", "October", "November", "December"];

const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august",
  "september", "october", "november", "december"];

export type ParsedQuery = {
  series: "fomc" | "cpi" | "jobs" | null;
  month: number | null;      // 1..12
  year: number | null;
  wantsNext: boolean;
};

const SERIES_WORDS: [ParsedQuery["series"], RegExp][] = [
  ["fomc", /\b(fed|fomc|federal reserve|rate (cut|hike|decision)|interest rates?|powell)\b/],
  ["cpi", /\b(cpi|inflation|consumer price)\b/],
  ["jobs", /\b(jobs?|unemployment|payrolls?|nfp|employment|labor)\b/],
];

export function parseQuery(q: string): ParsedQuery {
  const s = q.toLowerCase();
  let series: ParsedQuery["series"] = null;
  for (const [id, re] of SERIES_WORDS) if (re.test(s)) { series = id; break; }
  let month: number | null = null;
  MONTHS.forEach((m, i) => { if (new RegExp(`\\b(${m}|${m.slice(0, 3)})\\b`).test(s)) month = i + 1; });
  const ym = s.match(/\b(20\d{2})\b/);
  const year = ym ? Number(ym[1]) : null;
  const wantsNext = /\b(next|upcoming|this (week|month)|today|tomorrow)\b/.test(s) || month === null;
  return { series, month, year, wantsNext };
}
