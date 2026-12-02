# Probability Search Engine — Keyword Research Design

**Status:** Research plan, stage 1 complete 2026-11-30 (results in `keyword-research/` and design v1.1) · **Version:** 1.0 · **Date:** 2026-11-29

This study decides which search intents and data sources should shape the first release of the [Probability Search Engine](probability_search_engine_design.md).

## Research questions

1. Do people search for future-event probabilities directly, or do they use forecast, date, and target-price language?
2. Which search intents have recurring demand and a gap in the results that a probability page can fill?
3. Which opportunities can be answered with current, well-defined data that the site can publish?

Use U.S. English Google Search as the starting market. Record this scope on every measurement so the study can be rerun consistently.

## Sample and collection

Start with 60 seeds across three themes. For each theme, manually inspect five representative search results pages and investigate three actual candidate data sources or contracts. Expand to 500–1,000 distinct keywords if the first pass reveals viable opportunities. Review the best 100 keywords, grouping overlapping queries before choosing pages.

| Theme | Seed patterns | Comparison |
|---|---|---|
| Macro | next Fed rate cut odds, next CPI forecast, unemployment rate prediction | Explicit odds versus forecast or release intent |
| Stocks | NVDA price prediction, will NVDA hit $200, NVDA above $200 by year-end, NVDA earnings beat odds | Analyst targets versus price scenarios and exact probability requests |
| Policy and corporate events | government shutdown odds, SpaceX IPO odds, when will SpaceX go public | Probability versus date intent and one-off news spikes |

Generate about 20 seeds per theme using real events, a few representative tickers, dates, and wording variants. Expand with Google Ads Keyword Planner's Discover new keywords and submit manually constructed long tails for historical metrics. Export original rows with settings, timestamp, currency, and data provider. Preserve monthly values for the trailing 12 months, numeric values or reported ranges, and missing-value flags. Group close variants and avoid adding overlapping estimates. Inspect whether spikes repeat across event cycles.

## Working dataset

| Table | Row grain | Required fields |
|---|---|---|
| keywords | One normalized query per market and capture | keyword, theme, cluster_id, source, locale, collection date, monthly_search_volume or range, monthly_history, keyword_difficulty and method, CPC or top-of-page bid range, search_intent |
| serp_results | One organic result per query and capture | query ID, locale, device, capture date, organic rank 1–10, URL, domain, title, page type, quality or gap notes. Record SERP features separately. |
| page_opportunities | One proposed canonical page | cluster_id, primary query, alternate phrasing, proposed title, event definition, prediction_market_coverage, probability_calculation_method, event_lifetime, commercial_potential, source IDs, score, decision |
| source_rights | One source and usage assessment | source URL, exact contract or series ID, matched rules, quote quality, refresh availability, storage rights, public display rights, derived display rights, paid redistribution rights, evidence, checked date |

Store Google Ads competition separately from organic difficulty. Use one SEO provider for difficulty across the whole study or a manual low/medium/high rating with evidence. Use CPC as a directional signal about advertiser demand and preserve top-of-page bids as their own measure. An unavailable estimate remains unknown.

## Intent and SERP review

Record the dominant and secondary intents: live odds, general forecast, target price, event timing, event result, or another observed purpose. For the top 100 candidate keywords, capture the top 10 organic results using a consistent locale and device. Note live widgets, AI answers, and news packs that can satisfy the query on the results page. Record whether the results already provide current quotes, history, precise settlement rules, or useful comparisons. Group variants with similar results and a shared user task.

Use the same checks for each proposed page:

- `NVDA price prediction` could call for target prices and time horizons. If the SERP confirms that intent, offer that content first and evaluate a threshold probability as a module.
- `will NVDA hit $200 by June` needs a defined touch convention and deadline. An options-implied probability of closing above the threshold at expiration answers a different question.
- `next CPI forecast` could call for a consensus print. A data source that only gives point estimates supports a forecast page. A probability module needs an additional defensible method.

## Source feasibility and ranking

Map each shortlisted page to a concrete, verifiable source. Classify coverage as **exact with usable quotes**, **exact with weak quotes**, **related contract only**, or **no match**. Record threshold, operator, observation window, settlement source, revisions, time to expiry, and refresh cadence. Where an alternative method is available, record its inputs, assumptions, and output type. Inspect whether quotes are two-sided and sufficiently current during more than one observation.

Assess rights separately for API use, archival storage, public quotes, derived probabilities, and paid redistribution. A public endpoint alone leaves those permissions unresolved. Mark each state permitted, restricted, or pending with documentary evidence. Check publisher ad rules against the proposed page and any trade links or affiliate placement. Treat ad revenue as zero in the pilot decision.

A page needs a plausible match to the search intent, a usable source or demonstrable calculation, and evidence for its intended public use before entering the public pilot. Rank qualifying pages using initial weights:

| Factor | Weight | Rating on a 0–5 scale |
|---|---:|---|
| Demand | 35% | Trailing volume, breadth of distinct queries, recurring month-to-month interest |
| Gap in the SERP | 30% | Existing results fail to provide the current, exact, or historical answer |
| Repeatability | 20% | Days of useful life and whether the question renews across event cycles |
| Commercial potential | 15% | Observable reason to subscribe to updates, watchlists, or historical exports |

Calculate a 0–100 score as the weighted sum of ratings divided by five and multiplied by 100. Keep pending data rights and missing metrics visible. Flag whether volume ranges could change the ranking. Pass candidates with unresolved inputs to the research backlog.

## Pilot and decision

1. **Small sample:** Deliver 60 seeds, 15 representative SERP checks, nine candidate source checks, and three proposed pages. State which assumptions each page tests.
2. **Expanded shortlist:** If the sample reveals viable overlap, collect 500–1,000 keywords, manually review the strongest 100, and produce a ranked list of page opportunities with source evidence.
3. **Public pilot:** Publish 3–5 lightweight pages per top theme with an answer, methodology, and a clear update signup. Track indexing and actual queries in Search Console, plus source clicks, return visits, and confirmed signups. Compare pages over similar periods after indexing and account for event timing. Use task tests with target readers while organic observations accumulate.
4. **Decision:** Expand the strongest theme to 10–15 pages if users find the pages for relevant queries, the page answers their question, and data stays available on authorized terms. Revise positioning if forecast queries dominate. Keep the pilot small or pause expansion if available data repeatedly fails to match the question. Record search demand, competitive gaps, data rights, and the evidence behind the choice.

The sample size and weights are proposed operating choices. Search volumes, competitor rankings, usable market coverage, commercial rights, and advertising eligibility still require validation.

## References

- [Google Ads Keyword Planner](https://business.google.com/us/resources/articles/using-google-ads-keyword-planner/)
- [Google Ads historical metrics and close variants](https://developers.google.com/google-ads/api/docs/keyword-planning/generate-historical-metrics)
- [Kalshi Data Terms](https://kalshi-public-docs.s3.amazonaws.com/kalshi-data-terms-of-service.pdf)
- [Polymarket Terms of Use](https://polymarket.com/tos)
- [Google Publisher Restrictions for online gambling](https://support.google.com/publisherpolicies/answer/10437963)
