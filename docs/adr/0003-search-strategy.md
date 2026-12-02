# ADR-0003: Search in PostgreSQL: prefix match, ordered by name, keyset-paginated

- **Status:** Accepted, amended by ADR-0006 (normalization in TypeScript), ADR-0007 (prefix match, no ranking) and ADR-0009 (amenity filter is OR)
- **Date:** 2026-12-03

## Context

Typeahead search by partial name ("City" → "City Fitness Central"), fast at 100k+ facilities, combined with
an exact amenity filter. Storage is PostgreSQL (ADR-0004).

## Options

| Option                                  | Pros                                                                    | Cons                                                                                       |
| --------------------------------------- | ----------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| `ILIKE '%q%'` without index             | Trivial                                                                 | Sequential scan: O(N·L) per keystroke                                                      |
| **B-tree on `COLLATE "C"`**             | Fast prefix (`LIKE 'q%'`), same index gives the sort order              | Prefix only; no word-prefix/substring                                                      |
| Full-text search (`tsvector`)           | Stemming, ranking                                                       | Word-based: "Fitn" doesn't match without prefix tricks; stemming surprises on names        |
| pg_trgm + GIN (substring)               | Indexed substring _and_ word-prefix `LIKE`; similarity for future fuzzy | Bigger index; needs ≥ 1 full trigram for selectivity; recheck cost on very common trigrams |
| In-memory index (trie / n-gram) in Node | Sub-ms, no infra                                                        | Per-replica memory, rebuild on change, consistency on reload; duplicates the DB's job      |
| OpenSearch / Typesense / Meilisearch    | Built for search, typo tolerance, facets                                | New stateful system + sync pipeline (CDC); overkill at this size                           |

## Decision

PostgreSQL, **prefix** match on normalized text, ordered by name, keyset-paginated. (The first version of this ADR
chose substring matching with ranking; ADR-0007 narrowed it. The SQL normalizer was replaced by ADR-0006.)

- Normalization: `normalizeSearchText()` in TypeScript (lowercase, unaccent, drop apostrophes, fold punctuation to
  spaces). The importer stores the result in `facilities.name_search`; the service normalizes the query with the
  same function (ADR-0006).
- Matching: `name_search LIKE normalized_q || '%'` (LIKE metacharacters escaped; never a regex built from input).
  Served by the B-tree `(name_search COLLATE "C", id COLLATE "C")`. (`text_pattern_ops` was rejected: it serves
  `LIKE` but not `ORDER BY` or the keyset comparison.)
- Order: `(name_search COLLATE "C", id COLLATE "C")`, a total order, so keyset pagination (ADR-0005) never skips
  or repeats.
- Amenity filter: OR (any-of) semantics, one `EXISTS` over `facility_amenities` (amended by ADR-0009; first version was AND).
- No query: browse all, same order. A query that normalizes to nothing (`%`, `.*`) returns an empty page.

### Deferred: substring matching and ranking

Not implemented, deliberately, to keep the SQL and the cursor simple:

- **Substring / word-prefix** ("fit" → "City Fitness"): would need `pg_trgm` and a GIN `gin_trgm_ops` index, added in a
  later migration (not created today).
- **Ranking** (exact > prefix > word-prefix > substring, then name, then id): only useful once substring matching
  exists. It needs a `rank` expression in the select, order and keyset predicate, and `rank` in the cursor.
- Revisit when product asks for mid-name matches, or benchmarks show a need.

## To validate with benchmarks (bench/README.md)

- 1–2 character queries and very common prefixes ("fit" in the synthetic set) with deep pages.
- Plan stability with the amenity filter (B-tree range scan + `EXISTS` vs amenity-first).
- If substring matching is added: whether pg_trgm stays selective for 1–2 character queries.

## Consequences

- Production path: the same port (`FacilitySearch`) can get an OpenSearch adapter when typo-tolerance, synonyms
  or multi-field relevance become requirements, fed by CDC from Postgres. No HTTP or service changes.
- Fuzzy matching (`pg_trgm` `similarity()`) is not available today; it needs the extension and an index added in a later migration if product asks for it.
