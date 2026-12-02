# ADR-0005: Opaque keyset cursors, no total count

- **Status:** Accepted
- **Date:** 2026-12-03

## Context

Search results must be capped and pageable. Typeahead clients mostly read the first page.

## Options

| Option            | Pros                                              | Cons                                                                          |
| ----------------- | ------------------------------------------------- | ----------------------------------------------------------------------------- |
| offset/limit      | Simple; jump to page N                            | Unstable under concurrent writes (skips/dupes); `OFFSET 50000` scans 50k rows |
| **keyset cursor** | Stable, O(page) at any depth, uses the sort index | No random page access                                                         |
| `total` count     | Nice UI                                           | `count(*)` over the matched rows is as expensive as the search itself         |

## Decision

Keyset on the sort tuple `(name_search, id)` (it was `(rank, name_search, id)` before ADR-0007). Cursor = base64url(JSON) with a fingerprint of
(normalized query, amenities): replaying it against a different query is a 400. Not signed: tampering only
moves the caller within results they may already read, and the payload is schema-validated.
Response: `{ data, page: { limit, nextCursor, hasMore } }`, `limit` default 20, max 100 (configurable).
No `total`.

## Consequences

- Clients can't jump to page N (fine for typeahead and infinite scroll).
- If product needs "about N results", use `EXPLAIN` row estimates or a capped count (`LIMIT 1000`), not `count(*)`.
