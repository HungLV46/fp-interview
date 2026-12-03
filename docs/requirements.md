# Requirements and assumptions

## Functional

| ID      | Requirement                                                                       | Where                                                              |
| ------- | --------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| FR-1    | Search by partial name, case/accent-insensitive (`City` → "City Fitness Central") | `GET /v1/facilities?q=` (ADR-0003)                                 |
| FR-2    | Results include `id`, `name`, `address`                                           | `FacilitySummary`                                                  |
| FR-3    | Details by id: name, address, amenities                                           | `GET /v1/facilities/{id}`                                          |
| FR-4    | Both endpoints require a valid bearer token                                       | Global `AuthGuard` (ADR-0007)                                      |
| FR-5    | TypeScript throughout                                                             | `strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes` |
| Stretch | Amenity filter, pagination, health, OpenAPI, rate limiting, caching               | See [production-readiness.md](production-readiness.md)             |

## Non-functional

| ID                    | Target                                                                                                                                                                                            | How it is verified                |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------- |
| NFR-1 Performance     | Search **p95 ≤ 50 ms server-side** at N = 100k, 50 connections, warm process, auth cache hit. (~100 ms feels instant; minus 20–50 ms network.) Throughput target set after the first measurement. | `bench/` at 10k / 100k / 1M       |
| NFR-2 Reliability     | Bad input never crashes; every error is a problem+json with a predictable status                                                                                                                  | Integration tests, fatal handlers |
| NFR-3 Security        | No stack traces or internals in responses; bounded inputs; safe headers                                                                                                                           | Tests on 4xx/5xx mapping, helmet  |
| NFR-4 Operability     | Liveness/readiness, JSON logs with request id, Prometheus metrics, env config validated at boot                                                                                                   | `/health/*`, `/metrics`           |
| NFR-5 Maintainability | Swap storage/search or token verifier without touching HTTP code                                                                                                                                  | Two ports (architecture.md)       |

## Ambiguities resolved (assumptions)

| Question                | Decision                                                                                                                                                            |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| "Real-time"             | Typeahead-friendly: low latency, small pages, cheap repeated calls. **Not** push/WebSocket.                                                                         |
| Match semantics         | Substring on normalized text (covers prefix and word-prefix). Case-, accent- and punctuation-insensitive. No typo tolerance (yet; pg_trgm similarity is available). |
| Ranking                 | exact > prefix > word-prefix > substring, then name, then id. Deterministic so pagination is stable.                                                                |
| Empty / short `q`       | `q` omitted → browse all, paginated by name. `q` present → 1–100 chars after trim; whitespace-only is 400.                                                          |
| Address search          | Name only, per the brief. Address/suburb search is a likely follow-up (same index technique).                                                                       |
| Amenities semantics     | Exact canonical values, case-insensitive, **AND**. Unknown amenity → 400 (a typo should not look like "no results").                                                |
| `facilities` field name | Exposed as `amenities`: a facility having `facilities` is confusing.                                                                                                |
| Authorization           | Any authenticated member sees all facilities. Membership-tier visibility would live in the service layer.                                                           |
| Data freshness          | Loaded by an idempotent import; production ingestion (admin API / ETL / CDC) is a future concern.                                                                   |
| Unknown query params    | Rejected (400).                                                                                                                                                     |

## Data observations (assets/facilities.json)

- 100 records, uniform shape. Imported fields: `{ id, name, address, facilities[] }`; other fields are ignored.
- 31 distinct amenities; some are substrings of others (`Pool` / `Olympic Pool`), hence **exact** matching.
- `address` is one free-text string; not parsed into fields (no requirement needs it; parsing AU addresses
  reliably is its own project).
- No `updatedAt` / version: we add `updated_at` (trigger-maintained) for ETags.
- Invalid records fail the whole import (curated data: bad rows are upstream bugs).
- `auth.ts`: no signature check, no `exp` check, `exp` in **ms**, random 100–500 ms verify delay.

## Open questions for the product owner

1. Should search also match suburb/address ("gyms in Bondi")?
2. Is typo tolerance expected ("fitnes")?
3. Do membership tiers restrict which facilities a member can see or book?
4. Expected peak traffic and regions (sizing, multi-region reads)?
5. How fresh must data be after a facility is edited (seconds vs. hours)?
