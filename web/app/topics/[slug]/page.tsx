import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { EventPanel } from "@/components/EventPanel";
import { eventsInSeries, nextEvent, seriesByHub } from "@/lib/db";
import { formatEventTime, shortDate } from "@/lib/format";
import { SearchBox } from "../../SearchBox";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: { slug: string } }): Promise<Metadata> {
  const s = await seriesByHub(params.slug);
  if (!s) return {};
  return { title: s.hub_title, description: s.description, alternates: { canonical: `/topics/${s.hub_slug}` } };
}

export default async function Hub({ params }: { params: { slug: string } }) {
  const s = await seriesByHub(params.slug);
  if (!s) notFound();
  const [next, all] = await Promise.all([nextEvent(s.id), eventsInSeries(s.id)]);
  const now = new Date();
  const upcoming = all.filter((e) => new Date(e.scheduled_at) > now && e.id !== next?.id);
  const past = all.filter((e) => new Date(e.scheduled_at) <= now).reverse();
  return (
    <>
      <SearchBox />
      <p className="muted small">{s.hub_title}</p>
      {next ? <EventPanel event={next} series={s} /> : <section className="panel"><h1>{s.name}</h1><p>No upcoming event is listed yet.</p></section>}
      <p className="small">{s.description} <Link href={`/probability/${next?.slug ?? ""}`}>Permanent page for this event</Link></p>
      {upcoming.length > 0 && (<>
        <h2>Later events</h2>
        <ul className="events">{upcoming.map((e) => (
          <li key={e.id}><Link href={`/probability/${e.slug}`}>{e.title}</Link> · {e.calendar_reviewed ? formatEventTime(e.scheduled_at) : <>{shortDate(e.scheduled_at)} <span className="tag">date from market close, awaiting review</span></>}{!e.approved && <span className="muted"> · odds pending review</span>}</li>
        ))}</ul>
      </>)}
      {past.length > 0 && (<>
        <h2>Past events</h2>
        <ul className="events">{past.map((e) => (
          <li key={e.id}><Link href={`/probability/${e.slug}`}>{e.title}</Link> · {formatEventTime(e.scheduled_at)}</li>
        ))}</ul>
      </>)}
    </>
  );
}
