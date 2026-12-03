# Benchmarks

Measure first, then state targets with their conditions (NFR-1).

## Protocol

1. `docker compose up -d db` and run the API with production settings (`pnpm build && NODE_ENV=production pnpm start`).
2. Generate and load a dataset: `pnpm seed:generate --count 100000 && pnpm db:seed --file data/generated/facilities-100000.json`.
3. `VACUUM ANALYZE` (planner statistics), then `pnpm bench --label 100k`.
4. Repeat for 10k and 1M. Commit `bench/results/*.json` and summarize below.

Conditions to record with every result: machine (CPU/RAM), Node version, Postgres version, connections, duration,
dataset size, warm process, **auth cache hit** (the mock's 100–500 ms verify is measured separately).

## Results

| N                                                     | Scenario | p50 | p95 | p99 | req/s | Notes |
| ----------------------------------------------------- | -------- | --- | --- | --- | ----- | ----- |
| _pending: run after search is implemented (ADR-0003)_ |          |     |     |     |       |       |
