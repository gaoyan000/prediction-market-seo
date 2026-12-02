import type { MetadataRoute } from "next";
import { pool } from "@/lib/db";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = process.env.SITE_URL ?? "http://localhost:3000";
  const hubs = (await pool.query<{ hub_slug: string }>("SELECT hub_slug FROM event_series")).rows;
  const events = (await pool.query<{ slug: string; updated_at: Date }>(
    `SELECT e.slug, e.updated_at FROM events e JOIN source_contracts c ON c.event_id = e.id
     GROUP BY e.id HAVING bool_and(c.approval_status = 'approved')`)).rows;
  return [
    ...hubs.map((h) => ({ url: `${base}/topics/${h.hub_slug}`, changeFrequency: "hourly" as const, priority: 1 })),
    ...events.map((e) => ({ url: `${base}/probability/${e.slug}`, lastModified: e.updated_at, priority: 0.7 })),
  ];
}
