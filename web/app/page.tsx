import Link from "next/link";
import { allSeries, latestSnapshot, nextEvent } from "@/lib/db";
import { formatEventTime, headline } from "@/lib/format";
import { SearchBox } from "./SearchBox";

export const dynamic = "force-dynamic";

export default async function Home() {
  const series = await allSeries();
  const cards = await Promise.all(series.map(async (s) => {
    const ev = await nextEvent(s.id);
    const snap = ev?.approved ? await latestSnapshot(ev.id) : null;
    return { s, ev, head: ev && snap ? headline(ev.outcome_structure, s.id, snap.outcomes) : null };
  }));
  return (
    <>
      <h1>What markets expect from the next Fed decision, CPI and jobs report</h1>
      <SearchBox />
      <div className="cards">
        {cards.map(({ s, ev, head }) => (
          <Link key={s.id} href={`/topics/${s.hub_slug}`} className="card">
            <div className="muted small">{s.name}</div>
            <div className="big">{head ?? "Odds not published yet"}</div>
            <div className="small">{ev ? `${ev.title} · ${formatEventTime(ev.scheduled_at)}` : "No upcoming event listed"}</div>
          </Link>
        ))}
      </div>
    </>
  );
}
