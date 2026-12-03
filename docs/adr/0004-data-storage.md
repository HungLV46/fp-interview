# ADR-0004: PostgreSQL 18 + PostGIS, Kysely, explicit migrations

- **Status:** Accepted
- **Date:** 2026-12-03

## Context

The brief ships 100 records as JSON but asks for a design that handles 100k+. The original checklist planned
"in-memory now, Postgres later"; we chose Postgres from day one.

## Options

| Option                           | Pros                                                                    | Cons                                                                                                       |
| -------------------------------- | ----------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| In-memory index loaded from JSON | Zero infra, sub-ms                                                      | Not durable; memory × replicas; reload consistency; the "later" migration is a rewrite of the hardest part |
| **PostgreSQL**                   | Durable, indexed search (pg_trgm), geo (PostGIS), one system to operate | Needs a container locally and in tests                                                                     |
| Data-access: Prisma              | Great DX                                                                | Search SQL (`LIKE` + trigram, custom ranking, keyset) would be raw SQL anyway; extra engine                |
| Data-access: TypeORM             | Nest-native                                                             | Entity magic, weaker typing                                                                                |
| **Data-access: Kysely**          | Type-safe SQL builder, no runtime magic, raw SQL where it matters       | We hand-write table types (kept honest by integration tests)                                               |

## Decision

PostgreSQL 18 with `pg_trgm`, `unaccent`, `postgis` (image `postgis/postgis:18-3.6-alpine`, same in Compose
and Testcontainers). Kysely + `pg`, `CamelCasePlugin`. Schema: `facilities`, `amenities`, `facility_amenities`
(normalized; amenity names unique on a normalized key). Migrations are TypeScript, registered statically,
compiled into the runtime image and run as a **one-shot job before rollout**, never on app boot.

## Consequences

- Pool: `max` configurable, `statement_timeout` server-side, 2 s connect timeout.
- Readiness checks DB reachability **and** that the schema is at the migration this build expects.
- Loading: `importFacilities()` (idempotent upsert, all-or-nothing, batch 1000) is the seam that becomes the
  ingestion pipeline (admin API / ETL / CDC) in production.
