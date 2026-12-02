# Probability Search Engine

An SEO-first site that answers questions about scheduled U.S. macro events (Fed decisions, CPI, jobs reports) with market-implied probabilities, the release date, and how each event settles.

- Design: [docs/probability_search_engine_design.md](docs/probability_search_engine_design.md)
- Keyword research plan: [docs/keyword_research_design.md](docs/keyword_research_design.md)

## Running the MVP locally

Needs Postgres 16, Python 3.11+ and Node 20+.

```sh
export DATABASE_URL=postgresql://pm:pm@localhost:5432/pm

# ingestion
cd ingest && python -m venv ../.venv && ../.venv/bin/pip install -e '.[test]'
../.venv/bin/python -m pm_ingest schema          # create or migrate tables
../.venv/bin/python -m pm_ingest poll --loop 60  # poll Kalshi every 60 s
../.venv/bin/python -m pytest -q                 # tests (DB tests need DATABASE_URL)

# web
cd ../web && npm ci && npm test && npm run build && npm start   # http://localhost:3000
```

The site sends `noindex` and disallows all crawling unless `ALLOW_INDEXING=1`.
Which venue events are published is controlled by `approved_events` in
`catalog/catalog.yaml`; a change in a contract's venue rules revokes approval
until `python -m pm_ingest clear-rules-flag TICKER` is run after review.
