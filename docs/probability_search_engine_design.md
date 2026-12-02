# Probability Search Engine — Project Design

**Status:** Proposed, revised after keyword research stage 1 · **Version:** 1.2 · **Date:** 2026-12-01

## What changed in 1.2

- Fed is the first implementation. CPI starts with directly quoted thresholds, and Jobs coverage is provisional.
- Publish an outcome estimate only when its own quote passes the quality gates. Require coverage and consistency checks before displaying a complete distribution.
- Treat cross-venue equivalence and organic acquisition as hypotheses to verify before aggregation and expansion.

## Stage 1 research

The first round of the [Keyword Research Design](keyword_research_design.md) was completed on 2026-11-29 and 2026-11-30. It used Google Ads Keyword Planner volumes, a review of search results, and live order books from Kalshi and Polymarket. The evidence is in `keyword-research/`.

- **Launch vertical decided: U.S. macro.** The pilot topics are the Fed decision, CPI, and the jobs report. Stocks moves to the backlog.
- **Event-first positioning.** In the sampled keywords, event queries such as "next fed meeting", "cpi report", and "jobs report" show 10K–100K monthly searches each. "Fed rate odds" shows 100–1K and "will nvda hit $200" has no available estimate. Hubs answer event timing first and add market probabilities where coverage supports them.
- **Kalshi becomes the first connector.** The snapshot supports the main Fed outcomes and central CPI thresholds. Jobs quote quality is pending verification. Polymarket is the second connector and provides comparison quotes for Fed and CPI.
- **The quote size gate is set** at a proposed 100 contracts on both the best bid and the best ask.
- **The competitive picture is clearer.** Kalshi and Polymarket run their own SEO landing pages, and aggregators republish their odds. Differentiation must come from comparing venues, settlement detail, history, and the event calendar.

## Product and launch decision

Build an SEO-first probability lookup site organised around scheduled events. A visitor who searches for an upcoming event should find its date, its market-implied outcome probabilities, and recent changes, and should understand how the event settles. Canonical pages and on-site search use the same event catalog.

The launch vertical is U.S. macro, starting with three recurring topics:

| Pilot topic | Example demand (US, monthly) | Quote evidence from the 2026-11-30 UTC sample |
|---|---|---|
| Fed decision | fed meeting, next fed meeting, fomc meeting, fed interest rate decision: 10K–100K each | Kalshi KXFEDDECISION and Polymarket "Fed Decision in December". Three of five Kalshi outcomes pass the two-sided size gate. Both venues show a 1 pt spread for a 25 bp hike, with midpoints 1 pt apart. |
| CPI | cpi report, inflation report: 10K–100K; cpi forecast 1K–10K | Kalshi KXCPIYOY (graded thresholds) and Polymarket monthly annual-inflation buckets. Kalshi’s central thresholds have 1–2 pt spreads. The first release shows directly quoted thresholds. |
| Jobs report | jobs report, nonfarm payroll, unemployment jobs report: 10K–100K | Kalshi KXU3 unemployment thresholds are candidates. The saved snapshot has no KXU3 rows, so usable coverage is pending. Payrolls need a separately matched contract. |

Start with the Fed hub and one dated event page. Add CPI using directly quoted year-over-year thresholds. Keep Jobs in the pilot, with release timing from the official calendar and a clearly labeled unemployment probability module once its quote quality is verified. After observing demand, extend to 10–15 pages, covering past events and adjacent releases such as core CPI and payrolls versus unemployment. Then grow toward 25–40 reviewed questions if coverage and usage warrant it.

**Backlog, in score order:** an IPO timing hub ("anthropic ipo date" and "when will spacex go public" are each 10K–100K, but market quality isn't checked yet), S&P 500 year-end (Kalshi is liquid and Polymarket is not), and government shutdown (spiky demand, down about 90% year over year). Individual stock thresholds stay out of scope for now. Their search demand is for analyst price targets, and the matching Polymarket NVDA books had spreads of 5–59 pts with 5–30 contracts, from one Sunday observation.

## User experience

| Surface | Behavior |
|---|---|
| Home | Search, the event calendar for the next 30 days, and material moves with comparable quotes |
| Search | Match entity, outcome, date, operator, and threshold. Offer refinements when ambiguous, and record unanswered intents. |
| Event page | Lead with the event's date and time and the headline probability, for example "Dec 9 FOMC: 94% chance of a 25 bp hike". Then show the timestamp, 24-hour change where comparable, eligible outcomes with unavailable outcomes labeled, a chart, venue quotes and links, the resolution definition, and related questions. |
| Topic hub | The stable URL for the recurring event query, such as next Fed meeting, next CPI report, or next jobs report. Rolls forward to the next dated event, and links to past events with their market odds against the verified outcome. |
| Alerts | Optional email for a threshold crossing or material move after the core lookup works |

The hubs carry the high-volume queries, so their title and opening answer use the searcher's words: "Next Fed meeting: date and rate decision odds", not "Fed rate odds". The searcher's first need is often the date and time of the release, so every event page states it, with the official calendar as the source. Consensus forecasts are useful context but need a licensed source, which is an open question.

For "Will the Fed cut rates at its next meeting?", resolve "next" against the reviewed calendar and route to the dated proposition. Show eligible outcomes alongside the requested proposition, since the market can favor an outcome outside the searcher’s framing. The pilot snapshot had no executable Kalshi bid on either cut outcome. Mark those outcomes unavailable and retain the eligible headline from the hike contract. If "any cut" and "exactly 25 bp" are both plausible, show separate choices. If an event resolves, preserve its history and show the verified outcome. During a venue outage, show the latest observation with a stale label, or mark the current estimate unavailable.

## Canonical events and probabilities

Identify events with a stable ID and explicit proposition fields: subject, metric, direction, threshold or outcome, time window and timezone, settlement authority, rounding and revisions, and exceptional resolution rules. Keep versioned source mappings and original venue rule references. An intraday touch and a close above a strike get separate events. Manually approve the first mappings, and reconsider them when source rules change.

1. Normalize each venue's YES bid and ask into values from 0 to 1. For a YES/NO bid book, derive the YES ask from one minus the best NO bid. Store raw quotes, visible size, observation time, and source timestamp when available.
2. Compute the midpoint only from a valid two-sided quote with meaningful visible size. The initial gates are an observation within five minutes, a spread of at most 10 percentage points, and at least 100 contracts on both the best bid and the best ask. Treat 100 contracts as a provisional threshold. In the Sunday evening sample, three of the five Kalshi Fed outcomes (hold, 25 bp hike, larger hike) and the central CPI thresholds pass the size gate. The two cut outcomes have no visible bid, the two central unemployment thresholds fail on one side, and the sampled NVDA books fail. Recheck across weekday time windows and track pass rates by outcome. Treat zero visible size as a missing side and suppress its midpoint. Label a distribution complete only when all outcomes pass, the settlement rules establish mutually exclusive and exhaustive outcomes, and the probabilities pass a documented sum-to-one tolerance.
3. For equivalent contracts, average one eligible midpoint per venue. If only one qualifies, label the estimate single-source. Where venues differ by more than a proposed 10 percentage points, show each quote and mark the aggregate unavailable. Treat spreads as trading ranges. Label the estimate market implied.
4. Calculate 24-hour change using comparable method versions, venue sets, and baseline timestamps. Suppress comparisons when a valid baseline is missing, and break chart segments on methodology or availability changes. Last trade and venue-backfilled candles get separate labels.

**Mapping between venue structures.** The venues list the same event in different shapes, and the mapping must be explicit and versioned:

- **Fed.** Kalshi "Cut >25bps" and Polymarket "50+ bps decrease" are candidate matches. Check the cut boundaries, reference rates, FOMC statement and cancellation rules before approval. Store the rule references and review decision in the versioned mapping. Show separate venue quotes while equivalence is unresolved.
- **CPI and unemployment.** Kalshi lists graded thresholds ("above 3.6%") and Polymarket lists exact-value buckets ("3.7%"). An exact-value probability is the difference between adjacent thresholds, P(3.7) = P(>3.6) − P(>3.7). The sample gives an illustrative difference of 49% on Kalshi versus a 47% Polymarket bucket midpoint. This calculation requires adjacent strict thresholds, a discrete one-decimal settlement value, aligned observations and equivalent settlement rules. Defer exact-value CPI estimates from Kalshi until the derived method is validated.
- **Recession.** The venues settle on different definitions (NBER versus other rules). Treat them as related, not equivalent, and never average them.

For example, illustrative books at 54–60¢ and 58–64¢ produce midpoints of 57% and 61% and a combined headline of 59%. Store exact snapshot IDs behind the headline.

Ship `direct_market` first. Preserve a method type and version so later estimates can distinguish `derived_market`, `options_implied`, and `model_forecast`. A derived interval or exact value can subtract two comparable nested tail probabilities. Withhold it if the timestamps, sources, settlement rules, or ordering make the calculation unreliable. An options-implied terminal probability and a modeled probability of touching a price during a window need separately defined methods. An options-implied method is the likely route back into individual stocks.

## Data and application architecture

```mermaid
flowchart TD
  A["Approved data sources"] --> B["Python ingestion and quote checks"]
  G["Official release calendars"] --> B
  B --> C["Postgres catalog and snapshots"]
  C --> D["Next.js pages and search"]
  C --> E["Email alert worker"]
  C --> F["Research exports"]
```

| Table | Responsibilities |
|---|---|
| events, event_aliases | Canonical terms, identifiers, slug, lifecycle, aliases, resolution, scheduled release time |
| event_series | Recurring topic (FOMC, CPI, jobs), its hub slug, and the rule for "next" |
| source_contracts | Venue identifier, original rules, structure (threshold or bucket), approval status, mapping version |
| quote_snapshots | Normalized book, timestamps, size, quality and rejection reason |
| probability_snapshots | Event, value or unavailable reason, lineage, method version, effective time |
| alert_subscriptions, alert_deliveries | User consent, trigger state, unique delivery key, delivery attempts |

Prototype with a single permitted source. **Kalshi is the first connector** (trade-api v2 `events` with nested markets, and `markets/{ticker}/orderbook`), based on the Fed and CPI snapshot, with Jobs coverage to be verified. **Polymarket is second** (Gamma API for events, and the CLOB `book` endpoint for top of book). It provides comparison quotes for Fed and CPI. Cross-venue estimates require approved settlement mappings. Confirm rights separately for ingesting and storing quotes, public display, derived values, and redistribution before enabling each use. Poll approved markets every 1–5 minutes, subject to rate limits and source terms. Use idempotent writes by source and poll interval, and publish complete estimates transactionally. Render from stored data during provider downtime. Monitor stale quote rates, coverage, ingestion errors, and unexpected rule changes.

Load the FOMC, BLS CPI, and BLS Employment Situation calendars as reviewed reference data. They drive "next" resolution, the hub roll-forward, and the date shown on each page.

Use Postgres full-text search and trigram matching. Apply structured date and threshold matching before text ranking. Server-render canonical `/probability/{slug}` pages and `/topics/{slug}` hubs, with hubs such as `/topics/next-fed-meeting`, `/topics/cpi-report` and `/topics/jobs-report`. Include approved pages in the sitemap and link them from hubs. Keep arbitrary search URLs out of the index. Preserve useful resolved pages. Only publish a new URL when it serves a distinct search intent or event with an answer worth retaining.

## Competition

| Competitor type | Examples | Where it wins | Our answer |
|---|---|---|---|
| Venue landing pages | kalshi.com/economics/fed-rate-odds, polymarket.com/predictions/cpi | Rank for "odds" phrasing and show live single-venue numbers | Cross-venue view, settlement rules, history |
| Odds aggregators | Robinhood, Public, Lines.com, CryptoSlate, Prediction Hunt | Republish venue odds widely | Exact event definitions, quality gates, stale labels |
| Official and established sources | federalreserve.gov, BLS, CME FedWatch, news previews | Own the event queries (dates, releases, consensus) | One page answering date, probability distribution, and track record |

Keyword Planner's "Low" competition rating refers to ad bidders, not organic difficulty. Expect the event queries to be hard to rank for. The saved exports establish demand ranges. Per-query SERP records and page-opportunity scores are still pending. Record query, locale, device, capture date, ranking URLs and visible search features for the pilot terms. After indexing, use Search Console to check impressions and clicks for relevant event and forecast queries before expanding.

## Delivery and validation

| Stage | Scope | Exit check |
|---|---|---|
| ~~Research~~ (stage 1 done 2026-11-30) | Seeds, volumes, result pages, source checks | Done: macro chosen, three pilot topics, Kalshi first. Still open: data rights. |
| First build | Fed hub and dated page first, CPI threshold page next, and Jobs timing with odds gated on verified coverage | Reproduce each published estimate from its stored quotes, label unavailable outcomes, confirm settlement and release time, and verify storage and display rights before publishing market data |
| Search and coverage | Dated event pages, past-event history, search, chart, sitemap | Test 50 labeled queries, mostly in event phrasing. Aim for 85% correct first results on answerable queries, and check ambiguous or unsupported queries separately. |
| Reliability and return use | Add Polymarket where it passes the gates, then test alerts | Simulate stale quotes, conflicting settlements, venue changes, and retries. Alert only on a comparable crossing, and deduplicate delivery. |

The December 2026 events (jobs on Dec 4, FOMC on Dec 9, CPI on Dec 10) resolve before a four-week build could ship. So the first published dated pages target the next cycle after launch, while the hubs can link to resolved December pages where authorized observations and verified outcomes are available. Record the December books if rights allow storage.

A four-week build is a planning estimate, now that research is done and the pilot sources are identified. Instrument search success, qualified organic queries, repeat visits, and confirmed alert signups. Keep current answers free. Test paid watchlists, advanced alerts, and history when repeated usage indicates demand. Treat ad revenue as zero in the base case until eligibility and traffic are established. The generic query "prediction market" (10K–100K a month, top-of-page bid about $3.92) suggests advertiser interest in the category, which is not the same as eligibility to earn from it.

## Open questions

1. **Data rights.** Do Kalshi's Data Terms and Polymarket's Terms of Use permit storage, public display, derived values, and paid redistribution? Both venues also compete for the same keywords.
2. **Consensus forecasts.** Is there a licensed source for consensus CPI and jobs forecasts to show next to the market distribution?
3. **Exact volumes.** The ranges span a factor of 10. Treat these ranges as directional. Use observed Search Console queries to evaluate acquisition after launch.
4. **IPO timing hub.** Do the IPO-date markets pass the quality gates, and how do the venues define an IPO date?
5. **Weekday quote recheck.** Do the size and spread gates hold during market hours, and should NVDA be rechecked?

## Stock-market research track

This track is deferred until macro coverage is live. Preserve point-in-time quote snapshots and versioned event-to-company exposure mappings. Once coverage is sufficient, test whether probability changes improve subsequent excess-return or volatility forecasts over a baseline of prices, volume, and calendars. Use walk-forward splits grouped by event, enforce observation timestamps and release boundaries, and report out-of-sample incremental performance. Use the result to decide whether to develop paid event research or a financial-intelligence API. Macro events are the natural first input, because Fed, CPI, and jobs surprises move the whole market.

## References

- [Keyword Research Design](keyword_research_design.md) and the stage 1 evidence in `keyword-research/`: `keyword_planner_seeds_2026-11-30.csv`, `keyword_planner_ideas_2026-11-30.csv`, `quote-snapshot-2026-11-30.txt`
- [Polymarket developer documentation](https://docs.polymarket.com/)
- [Kalshi order-book API](https://docs.kalshi.com/api-reference/market/get-market-orderbook)
- [Kalshi Data Terms](https://kalshi-public-docs.s3.amazonaws.com/kalshi-data-terms-of-service.pdf)
- [Federal Reserve FOMC calendar](https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm)
- [Google Search Central canonical URLs](https://developers.google.com/search/docs/crawling-indexing/consolidate-duplicate-urls)
