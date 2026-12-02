-- Probability Search Engine: catalog and snapshot schema (MVP).
-- Apply with: psql "$DATABASE_URL" -f db/schema.sql   (idempotent)

CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- A recurring topic (FOMC, CPI, jobs). Its hub page rolls forward to the next event.
CREATE TABLE IF NOT EXISTS event_series (
    id            text PRIMARY KEY,               -- e.g. 'fomc'
    hub_slug      text UNIQUE NOT NULL,           -- e.g. 'next-fed-meeting'
    name          text NOT NULL,                  -- e.g. 'Fed rate decision'
    hub_title     text NOT NULL,                  -- searcher's words, used as <title>
    description   text NOT NULL,
    settlement_authority text NOT NULL,           -- e.g. 'Federal Reserve FOMC statement'
    settlement_summary text NOT NULL DEFAULT '',  -- plain-language summary, reviewed by a person
    calendar_url  text NOT NULL,                  -- official calendar
    updated_at    timestamptz NOT NULL DEFAULT now()
);

-- One dated event (a meeting or a release) with its outcomes.
CREATE TABLE IF NOT EXISTS events (
    id            text PRIMARY KEY,               -- e.g. 'fomc-2026-12'
    series_id     text NOT NULL REFERENCES event_series(id),
    slug          text UNIQUE NOT NULL,           -- /probability/{slug}
    title         text NOT NULL,
    scheduled_at  timestamptz NOT NULL,           -- reviewed release/announcement time
    calendar_reviewed boolean NOT NULL DEFAULT false,
    status        text NOT NULL DEFAULT 'scheduled'  -- scheduled | resolved | cancelled
                  CHECK (status IN ('scheduled','resolved','cancelled')),
    outcome_structure text NOT NULL               -- 'exclusive' (one of N) | 'thresholds' (graded "above X")
                  CHECK (outcome_structure IN ('exclusive','thresholds')),
    resolution_note text,                         -- plain-language settlement summary
    verified_outcome text,                        -- outcome key once resolved
    updated_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS events_series_time ON events(series_id, scheduled_at);
CREATE INDEX IF NOT EXISTS events_title_trgm ON events USING gin (title gin_trgm_ops);

CREATE TABLE IF NOT EXISTS event_aliases (
    event_id      text NOT NULL REFERENCES events(id) ON DELETE CASCADE,
    alias         text NOT NULL,
    PRIMARY KEY (event_id, alias)
);
CREATE INDEX IF NOT EXISTS event_aliases_trgm ON event_aliases USING gin (alias gin_trgm_ops);

-- A venue contract mapped to one outcome of an event. Mappings are versioned and approved by hand.
CREATE TABLE IF NOT EXISTS source_contracts (
    id            bigserial PRIMARY KEY,
    event_id      text NOT NULL REFERENCES events(id) ON DELETE CASCADE,
    outcome_key   text NOT NULL,                  -- e.g. 'hike_25', 'above_3.6'
    outcome_label text NOT NULL,                  -- e.g. 'Hike 25 bp', 'Above 3.6%'
    sort_order    int NOT NULL,
    venue         text NOT NULL,                  -- 'kalshi'
    venue_ticker  text NOT NULL,
    venue_url     text NOT NULL,
    rules_primary text,                           -- venue rule text as fetched
    rules_secondary text,
    mapping_version int NOT NULL DEFAULT 1,
    approval_status text NOT NULL DEFAULT 'pending'
                  CHECK (approval_status IN ('pending','approved','rejected')),
    rules_changed_at timestamptz,                 -- set when fetched rules differ from stored rules
    updated_at    timestamptz NOT NULL DEFAULT now(),
    UNIQUE (venue, venue_ticker, mapping_version)
);
CREATE INDEX IF NOT EXISTS source_contracts_event ON source_contracts(event_id);

-- Every top-of-book observation, accepted or rejected, with the reason.
CREATE TABLE IF NOT EXISTS quote_snapshots (
    id            bigserial PRIMARY KEY,
    contract_id   bigint NOT NULL REFERENCES source_contracts(id) ON DELETE CASCADE,
    poll_id       text NOT NULL,                  -- idempotency: one row per contract per poll
    observed_at   timestamptz NOT NULL,
    source_ts     timestamptz,
    yes_bid       numeric(6,4),
    yes_ask       numeric(6,4),
    bid_size      numeric(14,2),
    ask_size      numeric(14,2),
    last_price    numeric(6,4),
    volume_24h    numeric(16,2),
    open_interest numeric(16,2),
    passes_gates  boolean NOT NULL,
    rejection_reason text,                        -- null when passes_gates
    raw           jsonb NOT NULL,
    UNIQUE (contract_id, poll_id)
);
CREATE INDEX IF NOT EXISTS quote_snapshots_contract_time ON quote_snapshots(contract_id, observed_at DESC);

-- What the site publishes: one row per outcome per poll, a value or an unavailable reason, with lineage.
CREATE TABLE IF NOT EXISTS probability_snapshots (
    id            bigserial PRIMARY KEY,
    event_id      text NOT NULL REFERENCES events(id) ON DELETE CASCADE,
    outcome_key   text NOT NULL,
    poll_id       text NOT NULL,
    effective_at  timestamptz NOT NULL,
    value         numeric(6,4),                   -- null when unavailable
    unavailable_reason text,
    method        text NOT NULL DEFAULT 'direct_market',
    method_version int NOT NULL DEFAULT 1,
    single_source boolean NOT NULL DEFAULT true,
    quote_snapshot_ids bigint[] NOT NULL,         -- lineage
    UNIQUE (event_id, outcome_key, poll_id),
    CHECK ((value IS NULL) <> (unavailable_reason IS NULL))
);
CREATE INDEX IF NOT EXISTS probability_snapshots_event_time ON probability_snapshots(event_id, effective_at DESC);

-- Distribution-level status per poll (complete only when every outcome passes and sums check out).
CREATE TABLE IF NOT EXISTS distribution_snapshots (
    event_id      text NOT NULL REFERENCES events(id) ON DELETE CASCADE,
    poll_id       text NOT NULL,
    effective_at  timestamptz NOT NULL,
    complete      boolean NOT NULL,
    outcomes_total int NOT NULL,
    outcomes_available int NOT NULL,
    sum_of_values numeric(8,4),
    note          text,
    PRIMARY KEY (event_id, poll_id)
);

-- Search queries we could not answer, for coverage planning.
CREATE TABLE IF NOT EXISTS unanswered_queries (
    id            bigserial PRIMARY KEY,
    query         text NOT NULL,
    asked_at      timestamptz NOT NULL DEFAULT now()
);

-- Migrations for databases created before a column existed.
ALTER TABLE event_series ADD COLUMN IF NOT EXISTS settlement_summary text NOT NULL DEFAULT '';
