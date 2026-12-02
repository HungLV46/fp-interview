# ADR-0006: Normalize search text in TypeScript, not in a SQL function

- **Status:** Accepted (supersedes the `normalize_search_text()` part of ADR-0003)
- **Date:** 2026-12-03

## Context

ADR-0003 normalized search text with one SQL function, `normalize_search_text()`, used by two generated columns
(`facilities.name_search`, `amenities.name_key`) and called at query time. That guaranteed index/query agreement,
but the rule lived in a migration: it was awkward to unit test, to change (a new migration plus a rewrite of
stored columns) and to reuse (the application layer could not normalize without a round-trip).

## Options

| Option                              | Pros                                                          | Cons                                                                                                |
| ----------------------------------- | ------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| Keep the SQL function (ADR-0003)    | Index and query cannot drift; DB guarantees the stored column | Logic hidden in migrations; extra query per search; hard to unit test                               |
| **Pure TS function, plain columns** | Unit-testable, no extra query, one place to change            | Drift is possible if a writer bypasses the importer; stored data can go stale when the rule changes |

## Decision

- `normalizeSearchText()` in `modules/facilities/domain/search-text.ts` is the single normalizer: NFD + strip
  combining marks (plus a small fold table for `ß æ œ ø ł đ ð þ`), lowercase, drop apostrophes, fold every run
  of non-letter/digit to one space, trim.
- `FacilitiesService` normalizes the query before calling the port; the importer writes `name_search` and
  `name_key` with the same function. The adapter never normalizes.
- The initial migration declares both columns as ordinary `NOT NULL` columns (no SQL function, no `unaccent`
  extension). The project is pre-release, so the single migration was rewritten and databases are rebuilt.
- A query that normalizes to nothing (`%`, `.*`) returns an empty page.

## Consequences

- Any new writer of `facilities` / `amenities` must go through the importer (or call `normalizeSearchText`).
- Changing the rule means re-running the import (or a backfill) so stored values match.
