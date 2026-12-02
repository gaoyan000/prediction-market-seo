import { Pool } from "pg";
import type { Outcome } from "./format";

const g = globalThis as unknown as { __pmPool?: Pool };
export const pool = g.__pmPool ?? new Pool({ connectionString: process.env.DATABASE_URL ?? "postgresql://pm:pm@localhost:5432/pm", max: 5 });
g.__pmPool = pool;

export type Series = {
  id: string; hub_slug: string; name: string; hub_title: string; description: string;
  settlement_authority: string; settlement_summary: string; calendar_url: string;
};

export type EventRow = {
  id: string; series_id: string; slug: string; title: string; scheduled_at: Date;
  calendar_reviewed: boolean; status: string; outcome_structure: "exclusive" | "thresholds";
  resolution_note: string | null; verified_outcome: string | null;
  approved: boolean; venue_url: string | null;
};

export type Snapshot = {
  eventId: string;
  effectiveAt: Date | null;
  complete: boolean;
  note: string | null;
  outcomes: Outcome[];
};

const EVENT_COLS = `e.id, e.series_id, e.slug, e.title, e.scheduled_at, e.calendar_reviewed, e.status,
  e.outcome_structure, e.resolution_note, e.verified_outcome,
  coalesce(bool_and(c.approval_status = 'approved'), false) AS approved,
  min(c.venue_url) AS venue_url`;

export async function allSeries(): Promise<Series[]> {
  return (await pool.query<Series>("SELECT * FROM event_series ORDER BY array_position(ARRAY['fomc','cpi','jobs'], id)")).rows;
}

export async function seriesByHub(slug: string): Promise<Series | null> {
  return (await pool.query<Series>("SELECT * FROM event_series WHERE hub_slug = $1", [slug])).rows[0] ?? null;
}

export async function seriesById(id: string): Promise<Series | null> {
  return (await pool.query<Series>("SELECT * FROM event_series WHERE id = $1", [id])).rows[0] ?? null;
}

export async function eventsInSeries(seriesId: string): Promise<EventRow[]> {
  return (await pool.query<EventRow>(
    `SELECT ${EVENT_COLS} FROM events e LEFT JOIN source_contracts c ON c.event_id = e.id
     WHERE e.series_id = $1 GROUP BY e.id ORDER BY e.scheduled_at`, [seriesId])).rows;
}

/** "Next" = the first event whose scheduled time has not passed. */
export async function nextEvent(seriesId: string, now = new Date()): Promise<EventRow | null> {
  return (await pool.query<EventRow>(
    `SELECT ${EVENT_COLS} FROM events e LEFT JOIN source_contracts c ON c.event_id = e.id
     WHERE e.series_id = $1 AND e.scheduled_at > $2 AND e.status = 'scheduled'
     GROUP BY e.id ORDER BY e.scheduled_at LIMIT 1`, [seriesId, now])).rows[0] ?? null;
}

export async function eventBySlug(slug: string): Promise<EventRow | null> {
  return (await pool.query<EventRow>(
    `SELECT ${EVENT_COLS} FROM events e LEFT JOIN source_contracts c ON c.event_id = e.id
     WHERE e.slug = $1 GROUP BY e.id`, [slug])).rows[0] ?? null;
}

const n = (v: string | null) => (v === null ? null : Number(v));

/** Latest published poll for an event, with quotes behind each value and a comparable 24h change. */
export async function latestSnapshot(eventId: string): Promise<Snapshot> {
  const latest = (await pool.query<{ poll_id: string; effective_at: Date; complete: boolean; note: string }>(
    `SELECT poll_id, effective_at, complete, note FROM distribution_snapshots
     WHERE event_id = $1 ORDER BY effective_at DESC LIMIT 1`, [eventId])).rows[0];
  if (!latest) return { eventId, effectiveAt: null, complete: false, note: null, outcomes: [] };

  const rows = (await pool.query(
    `WITH cur AS (
       SELECT p.outcome_key, p.value, p.unavailable_reason, p.method_version, p.effective_at, p.quote_snapshot_ids[1] AS qid
       FROM probability_snapshots p WHERE p.event_id = $1 AND p.poll_id = $2),
     base AS (   -- closest poll 23-25h earlier, same method version, value present
       SELECT DISTINCT ON (p.outcome_key) p.outcome_key, p.value, p.method_version
       FROM probability_snapshots p
       WHERE p.event_id = $1 AND p.value IS NOT NULL
         AND p.effective_at BETWEEN $3::timestamptz - interval '25 hours' AND $3::timestamptz - interval '23 hours'
       ORDER BY p.outcome_key, abs(extract(epoch FROM (p.effective_at - ($3::timestamptz - interval '24 hours'))))
     )
     SELECT c.outcome_key, c.outcome_label, c.sort_order, c.rules_primary, cur.value::text, cur.unavailable_reason,
            q.raw->>'yes_sub_title' AS venue_title, q.yes_bid::text, q.yes_ask::text, q.bid_size::text, q.ask_size::text,
            CASE WHEN cur.value IS NOT NULL AND base.value IS NOT NULL AND base.method_version = cur.method_version
                 THEN ((cur.value - base.value) * 100)::text END AS change
     FROM source_contracts c
     JOIN cur ON cur.outcome_key = c.outcome_key
     LEFT JOIN quote_snapshots q ON q.id = cur.qid
     LEFT JOIN base ON base.outcome_key = c.outcome_key
     WHERE c.event_id = $1 AND c.approval_status = 'approved'
     ORDER BY c.sort_order`, [eventId, latest.poll_id, latest.effective_at])).rows;

  return {
    eventId, effectiveAt: latest.effective_at, complete: latest.complete, note: latest.note,
    outcomes: rows.map((r) => ({
      key: r.outcome_key, label: r.outcome_label, order: r.sort_order,
      value: n(r.value), unavailableReason: r.unavailable_reason,
      bid: n(r.yes_bid), ask: n(r.yes_ask), bidSize: n(r.bid_size), askSize: n(r.ask_size),
      change24h: n(r.change), rules: r.rules_primary?.replace(/\s+/g, " "), venueTitle: r.venue_title,
    })),
  };
}

export type HistoryPoint = { t: Date; v: number | null };

/** Per-outcome history for the chart; nulls mark gaps so the chart breaks segments there. */
export async function history(eventId: string, days = 7): Promise<Record<string, HistoryPoint[]>> {
  const rows = (await pool.query<{ outcome_key: string; effective_at: Date; value: string | null }>(
    `SELECT outcome_key, effective_at, value::text FROM probability_snapshots
     WHERE event_id = $1 AND effective_at > now() - ($2 || ' days')::interval
     ORDER BY effective_at`, [eventId, String(days)])).rows;
  const out: Record<string, HistoryPoint[]> = {};
  for (const r of rows) (out[r.outcome_key] ??= []).push({ t: r.effective_at, v: n(r.value) });
  return out;
}

export async function recordUnanswered(query: string): Promise<void> {
  await pool.query("INSERT INTO unanswered_queries (query) VALUES ($1)", [query.slice(0, 500)]);
}

export async function searchEvents(q: string): Promise<(EventRow & { score: number })[]> {
  return (await pool.query(
    `SELECT ${EVENT_COLS}, max(greatest(similarity(e.title, $1), coalesce(similarity(a.alias, $1), 0))) AS score
     FROM events e LEFT JOIN source_contracts c ON c.event_id = e.id
     LEFT JOIN event_aliases a ON a.event_id = e.id
     GROUP BY e.id HAVING max(greatest(similarity(e.title, $1), coalesce(similarity(a.alias, $1), 0))) > 0.2
     ORDER BY score DESC, e.scheduled_at LIMIT 10`, [q])).rows;
}
