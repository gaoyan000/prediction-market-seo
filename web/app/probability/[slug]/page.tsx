import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { EventPanel } from "@/components/EventPanel";
import { eventBySlug, seriesById } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: { slug: string } }): Promise<Metadata> {
  const e = await eventBySlug(params.slug);
  if (!e) return {};
  return { title: `${e.title}: odds and release time`, alternates: { canonical: `/probability/${e.slug}` } };
}

export default async function EventPage({ params }: { params: { slug: string } }) {
  const e = await eventBySlug(params.slug);
  if (!e) notFound();
  const s = await seriesById(e.series_id);
  if (!s) notFound();
  return (
    <>
      <p className="small"><Link href={`/topics/${s.hub_slug}`}>← {s.hub_title}</Link></p>
      <EventPanel event={e} series={s} />
    </>
  );
}
