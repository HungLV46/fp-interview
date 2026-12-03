# ADR-0003: Search in PostgreSQL with pg_trgm (GIN), ranked, keyset-paginated

- **Status:** Accepted (implementation in progress)
- **Date:** 2026-12-03

## Context

Typeahead search by partial name ("City" → "City Fitness Central"), fast at 100k+ facilities, combined with
an exact amenity filter. Storage is PostgreSQL (ADR-0004).

## Options

| Option                                  | Pros                                                                    | Cons                                                                                       |
| --------------------------------------- | ----------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| `ILIKE '%q%'` without index             | Trivial                                                                 | Sequential scan: O(N·L) per keystroke                                                      |
| B-tree `text_pattern_ops`               | Fast prefix (`LIKE 'q%'`)                                               | Prefix only; no word-prefix/substring                                                      |
| Full-text search (`tsvector`)           | Stemming, ranking                                                       | Word-based: "Fitn" doesn't match without prefix tricks; stemming surprises on names        |
| **pg_trgm + GIN**                       | Indexed substring _and_ word-prefix `LIKE`; similarity for future fuzzy | Bigger index; needs ≥ 1 full trigram for selectivity; recheck cost on very common trigrams |
| In-memory index (trie / n-gram) in Node | Sub-ms, no infra                                                        | Per-replica memory, rebuild on change, consistency on reload; duplicates the DB's job      |
| OpenSearch / Typesense / Meilisearch    | Built for search, typo tolerance, facets                                | New stateful system + sync pipeline (CDC); overkill at this size                           |

## Decision

- One SQL function `normalize_search_text()` (lowercase, unaccent, drop apostrophes, fold punctuation to
  spaces), used for the **stored generated column** `name_search` _and_ at query time: index-time and
  query-time normalization cannot drift.
- Indexes: GIN `gin_trgm_ops` on `name_search` (substring/word-prefix); B-tree `(name_search text_pattern_ops, id)`
  (prefix + keyset order).
- Matching: `name_search LIKE '%' || normalize(q) || '%'` (LIKE metacharacters in `q` escaped; never a regex
  built from input).
- Ranking (deterministic, total order): `0` exact · `1` prefix · `2` word-prefix · `3` substring, then
  `name_search`, then `id`.
- Amenity filter: AND semantics via `facility_amenities` (`EXISTS` per amenity or `GROUP BY … HAVING count = n`;
  choose by `EXPLAIN ANALYZE` at 100k/1M).
- No query: browse all, ordered by `name_search, id`.

## To validate with benchmarks (bench/README.md)

- 1–2 character queries: whether pg_trgm stays selective, or they should be served prefix/word-prefix only via
  the B-tree.
- Very common terms ("fit" in the synthetic set) with deep pages.
- Plan stability with amenity filter + trigram (BitmapAnd vs nested loop).

## Consequences

- Production path: the same port (`FacilitySearch`) can get an OpenSearch adapter when typo-tolerance, synonyms
  or multi-field relevance become requirements, fed by CDC from Postgres. No HTTP or service changes.
- Fuzzy matching (`similarity()`, `%` operator) is available on the same index if product asks for it.
