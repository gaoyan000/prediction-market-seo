export const metadata = { title: "Methodology" };

export default function Methodology() {
  return (
    <section className="panel">
      <h1>How the numbers are computed</h1>
      <p>Each probability is the midpoint of the best bid and best ask for one Kalshi contract, labelled market-implied. It is not a forecast of ours.</p>
      <h2>Quality gates</h2>
      <p>An outcome is shown only when its own quote passes all of these. Otherwise it is marked unavailable with the reason:</p>
      <ul>
        <li>The quote was observed within the last 5 minutes.</li>
        <li>Both sides are quoted, and an empty side counts as missing.</li>
        <li>The spread is 10 percentage points or less.</li>
        <li>At least 100 contracts are on both the best bid and the best ask. This threshold is provisional.</li>
      </ul>
      <p>A distribution is called complete only when every outcome passes and, for mutually exclusive outcomes, the values sum to 100% within 5 points. Graded thresholds must not increase as the threshold rises.</p>
      <h2>24-hour change</h2>
      <p>The change compares against the poll closest to 24 hours earlier (within 23 to 25 hours) made with the same method version. It is blank when no comparable value exists.</p>
      <h2>Dates and settlement</h2>
      <p>Event dates come from the Federal Reserve FOMC calendar and the BLS release schedule. Dates not yet reviewed are labelled. Settlement rules are quoted from the venue&apos;s contract terms, and each contract mapping is reviewed by a person before its numbers are published. If the venue changes a contract&apos;s rules, publication stops until the change is reviewed.</p>
      <h2>Traceability</h2>
      <p>Every published number is stored with the ID of the exact quote it came from, so it can be reproduced.</p>
    </section>
  );
}
