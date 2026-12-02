import Link from "next/link";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { allSeries, eventsInSeries, nextEvent, recordUnanswered, searchEvents } from "@/lib/db";
import { MONTH_NAMES, formatEventTime, parseQuery } from "@/lib/format";
import { SearchBox } from "../SearchBox";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Search", robots: { index: false, follow: true } };

export default async function Search({ searchParams }: { searchParams: { q?: string } }) {
  const q = (searchParams.q ?? "").trim();
  if (!q) return <SearchBox />;
  const parsed = parseQuery(q);
  const series = await allSeries();

  // Structured match first: series + "next" or a named month, then text ranking.
  if (parsed.series) {
    const s = series.find((x) => x.id === parsed.series)!;
    if (parsed.month) {
      const evs = await eventsInSeries(s.id);
      const hit = evs.find((e) => e.slug.includes(MONTH_NAMES[parsed.month!].toLowerCase()) && (!parsed.year || e.slug.endsWith(String(parsed.year))));
      if (hit) redirect(`/probability/${hit.slug}`);
    } else if (await nextEvent(s.id)) {
      redirect(`/topics/${s.hub_slug}`);
    }
  }
  const hits = await searchEvents(q);
  if (hits.length === 0) await recordUnanswered(q);
  return (
    <>
      <SearchBox q={q} />
      {hits.length === 0 ? (
        <section className="panel">
          <h1>No matching event yet</h1>
          <p>We currently cover the Fed rate decision, CPI inflation and the jobs report. We have logged this question to plan coverage.</p>
          <ul>{series.map((s) => <li key={s.id}><Link href={`/topics/${s.hub_slug}`}>{s.hub_title}</Link></li>)}</ul>
        </section>
      ) : (
        <section className="panel">
          <h1>Did you mean</h1>
          <ul className="events">{hits.map((e) => <li key={e.id}><Link href={`/probability/${e.slug}`}>{e.title}</Link> · {formatEventTime(e.scheduled_at)}</li>)}</ul>
        </section>
      )}
    </>
  );
}
