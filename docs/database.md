# Database: migrations and seeds

Schema decisions are in [ADR-0004](adr/0004-data-storage.md) and [ADR-0003](adr/0003-search-strategy.md).

## Commands

All of them read `.env` if present (`cp .env.example .env`), otherwise the shell environment.

| Command                                    | What it does                                                                       |
| ------------------------------------------ | ---------------------------------------------------------------------------------- |
| `pnpm db:migrate`                          | Apply pending migrations (idempotent)                                              |
| `pnpm db:migrate:status`                   | List migrations, applied or pending                                                |
| `pnpm db:migrate:down`                     | Revert the latest migration (local recovery only)                                  |
| `pnpm db:reset`                            | Revert all, re-apply, seed the sample data. **Refused when `NODE_ENV=production`** |
| `pnpm db:seed [--file f.json]`             | Upsert facilities (default: the 100 sample records)                                |
| `pnpm seed:generate --count N [--seed 42]` | Write `data/generated/facilities-N.json` (deterministic synthetic data)            |

`docker compose up` runs the same steps as one-shot services: `db` → `migrate` → `seed` → `api`.

## Migrations

- **Where:** `src/infrastructure/database/migrations/<yyyymmddNN>-<name>.ts`, exporting `up` and `down`, and
  registered in `migrations/index.ts` (a static registry: the same code runs under tsx, Vitest and compiled `dist/`).
- **Typing:** migrations take `Kysely<unknown>`, never the app's `DB` type. A migration describes the schema _at
  that point in time_, so it must not change when the current table types change.
- **When they run:** as a one-shot job _before_ the rollout, using the same image that serves traffic
  (`node dist/infrastructure/database/migrate.js`). Never on app boot, because N replicas racing to migrate is a
  classic outage. Readiness stays `503 outdated_schema` until the schema matches the build.
- **Production changes are expand → migrate data → contract**, across separate deploys, so the previous version
  keeps working against the new schema. That is what makes "roll back = deploy the previous image" safe.
  Production never runs `down`; a bad migration is fixed by rolling forward.
- **Tested:** `test/migrations.test.ts` proves `down` fully reverts and `up` re-applies. Every integration test runs
  on a database cloned from a freshly migrated template.
- **Large tables:** use `CREATE INDEX CONCURRENTLY` (outside a transaction) and add `NOT NULL` via `NOT VALID` +
  `VALIDATE CONSTRAINT`, so writes are not blocked.

## Seeds

- `importFacilities()` (`modules/facilities/infrastructure/facility-import.ts`) is the single loader. The seed
  script and the integration tests both use it.
- **Validated first, all-or-nothing:** the whole file is checked against a strict zod schema, and any invalid record
  fails the seed (a curated dataset with bad rows is an upstream bug to fix, not to skip). The import runs in one
  transaction.
- **Idempotent:** upsert by `id`, amenity links replaced per facility, amenity names de-duplicated on a normalized
  key (`pool` = `Pool`).
- Seeds are **dev/benchmark only**. Production data arrives through an ingestion path (admin API / ETL / CDC) that
  reuses the same importer.

### Measured

| Records | Time  | Loader RSS | Table + indexes |
| ------- | ----- | ---------- | --------------- |
| 100     | 0.1 s | —          | 272 kB          |
| 100,000 | 16 s  | 280 MB     | 46 MB           |

The loader parses the whole JSON file into memory and inserts in batches of 1,000. That is fine up to about 100k
records. **For 1M, switch to streaming NDJSON + `COPY` into a staging table, then one `INSERT … SELECT … ON CONFLICT`.**
That is roughly 10× faster with constant memory. Not built yet; it is needed only for the 1M benchmark.
