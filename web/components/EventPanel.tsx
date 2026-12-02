import Link from "next/link";
import { history, latestSnapshot, type EventRow, type Series } from "@/lib/db";
import { REASON_TEXT, formatEventTime, formatObserved, headline, pct, signedPts, staleness } from "@/lib/format";
import { Chart } from "./Chart";

export async function EventPanel({ event, series, headingLevel = 1 }: { event: EventRow; series: Series; headingLevel?: 1 | 2 }) {
  const H = headingLevel === 1 ? "h1" : "h2";
  const when = formatEventTime(event.scheduled_at);
  const resolved = event.status !== "scheduled" || new Date(event.scheduled_at) < new Date();

  if (!event.approved) {
    return (
      <section className="panel">
        <H>{event.title}</H>
        <p className="when">{when}{!event.calendar_reviewed && <span className="tag">date from market close time, awaiting calendar review</span>}</p>
        <p className="notice">Odds are not published for this event yet: its market mapping is awaiting review.</p>
      </section>
    );
  }

  const snap = await latestSnapshot(event.id);
  const hist = await history(event.id);
  const head = headline(event.outcome_structure, series.id, snap.outcomes);
  const fresh = snap.effectiveAt ? staleness(snap.effectiveAt) : "stale";
  const available = snap.outcomes.filter((o) => o.value !== null);
  const unavailable = snap.outcomes.filter((o) => o.value === null);
  const labels = Object.fromEntries(snap.outcomes.map((o) => [o.key, o.label]));
  const shown = event.outcome_structure === "thresholds" ? available : snap.outcomes;

  return (
    <section className="panel">
      <H>{event.title}</H>
      <p className="when">
        {resolved ? "Released " : ""}{when}
        {event.calendar_reviewed ? <span className="tag ok">official calendar</span> : <span className="tag">date from market close time, awaiting calendar review</span>}
      </p>

      {head ? (
        <p className="headline">{head}</p>
      ) : (
        <p className="headline muted">No outcome currently passes the quality gates.</p>
      )}

      <p className="meta">
        Market-implied, single source (Kalshi).{" "}
        {snap.effectiveAt ? <>Quotes as of {formatObserved(snap.effectiveAt)}</> : "No quotes yet"}
        {snap.effectiveAt && fresh === "stale" && <span className="tag warn">stale: latest quotes are over 15 minutes old</span>}
      </p>

      <table className="outcomes">
        <thead>
          <tr><th>Outcome</th><th>Probability</th><th>24h</th><th>Bid / ask</th><th>Size (bid / ask)</th></tr>
        </thead>
        <tbody>
          {shown.map((o) => (
            <tr key={o.key} className={o.value === null ? "unavail" : ""}>
              <td>{o.label}</td>
              <td>
                {o.value !== null ? (
                  <span className="bar"><i style={{ width: `${Math.max(o.value * 100, 1)}%` }} /><b>{pct(o.value)}</b></span>
                ) : (
                  <span className="muted">Unavailable: {REASON_TEXT[o.unavailableReason ?? "no_quote"] ?? o.unavailableReason}</span>
                )}
              </td>
              <td>{o.change24h !== null ? signedPts(o.change24h) : <span className="muted">—</span>}</td>
              <td>{o.bid !== null && o.ask !== null ? `${Math.round(o.bid * 100)}¢ / ${Math.round(o.ask * 100)}¢` : "—"}</td>
              <td>{o.bidSize !== null ? `${Math.round(o.bidSize).toLocaleString()} / ${Math.round(o.askSize ?? 0).toLocaleString()}` : "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>

      {event.outcome_structure === "thresholds" && unavailable.length > 0 && (
        <details className="muted">
          <summary>{unavailable.length} other thresholds are not shown because their quotes fail the quality gates</summary>
          <ul>{unavailable.map((o) => <li key={o.key}>{o.label}: {REASON_TEXT[o.unavailableReason ?? "no_quote"]}</li>)}</ul>
        </details>
      )}
      <p className="muted small">
        {snap.complete ? "Complete distribution: every outcome passes the quality gates." :
          `Partial view: ${snap.note ?? "some outcomes unavailable"}. Probabilities are shown only for outcomes whose own quote passes the gates (fresh within 5 minutes, spread of 10 points or less, at least 100 contracts on each side).`}
      </p>

      <h3>Last 7 days</h3>
      <Chart series={hist} labels={labels} />

      <h3>How this settles</h3>
      <p>{series.settlement_summary || `${series.settlement_authority}.`}</p>
      <details className="small">
        <summary>Venue rule text for each outcome (Kalshi)</summary>
        <p className="muted">Quoted as Kalshi publishes it. Where the rule text is ambiguous, the contract name shows which outcome it covers.</p>
        <ul>{snap.outcomes.filter((o) => o.rules).map((o) => <li key={o.key}><b>{o.label}</b>{o.venueTitle && <> (Kalshi contract “{o.venueTitle}”)</>}: “{o.rules}”</li>)}</ul>
        {event.resolution_note && <p className="muted">{event.resolution_note}</p>}
      </details>
      <p className="small">
        Source market: {event.venue_url ? <a href={event.venue_url} rel="nofollow noopener" target="_blank">Kalshi</a> : "Kalshi"} ·
        Official calendar: <a href={series.calendar_url} rel="noopener" target="_blank">{new URL(series.calendar_url).hostname}</a> ·{" "}
        <Link href="/methodology">How we compute these numbers</Link>
      </p>
    </section>
  );
}
