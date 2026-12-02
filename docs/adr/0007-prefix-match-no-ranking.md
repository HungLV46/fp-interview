# ADR-0007: Prefix matching and name ordering; substring match and ranking deferred

- **Status:** Accepted (supersedes the matching and ranking decisions of ADR-0003; amends the sort key in ADR-0005)
- **Date:** 2026-12-03

## Context

ADR-0003 matched any substring (`LIKE '%q%'`, GIN trigram) and ranked results exact > prefix > word-prefix >
substring. That is more machinery than the requirement needs ("City" → "City Fitness Central"): a ranking
expression repeated in `SELECT`, `ORDER BY` and the keyset predicate, a `rank` field in the cursor, and a query
shape that is harder to read, test and index.

## Options

| Option                                 | Pros                                                | Cons                                                         |
| -------------------------------------- | --------------------------------------------------- | ------------------------------------------------------------ |
| Substring + 4-level ranking (ADR-0003) | Finds "fit" in "City Fitness"; best matches first   | Complex SQL and cursor; trigram recheck cost on common terms |
| **Prefix match, ordered by name, id**  | One predicate, served by the B-tree; trivial keyset | "fit" does not find "City Fitness"; no relevance order       |

## Decision

- Match: `name_search LIKE normalized_q || '%'` (LIKE metacharacters escaped).
- Order: `(name_search COLLATE "C", id COLLATE "C")`; cursor `{ f, n, i }`. No `rank`.
- No query: browse everything in the same order.

### Deferred, on purpose

- **Substring / word-prefix matching** ("fit" → "City Fitness"): needs a new `pg_trgm` extension and a
  GIN `gin_trgm_ops` index (a later migration); neither exists today.
- **Ranking** (exact > prefix > word-prefix > substring): only meaningful once substring matching exists. It would
  add a `rank` expression to the select, order and keyset predicate, and `rank` to the cursor (invalidating old
  cursors, which is fine: they are short-lived and fingerprinted).
- Revisit if product asks for mid-name matches, or benchmarks (bench/README.md) show a need.

## Consequences

- Simpler SQL, cursor and tests; prefix queries use the B-tree and stay fast at any depth.
- Users must type the start of the name; a query like "fitness" returns nothing for "City Fitness Central".
- No trigram index or `pg_trgm` extension is created, so writes stay cheap; add them when substring search is planned.
