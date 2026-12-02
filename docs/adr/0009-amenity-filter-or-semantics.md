# ADR-0009: Amenity filter uses OR (any-of) semantics

- **Status:** Accepted, amends ADR-0003 (amenity filter was AND)
- **Date:** 2026-12-03

## Context

The brief says: "Filter facilities by amenities (e.g., return only facilities with "Pool" or "Sauna")". ADR-0003
read this as AND (a facility must have every requested amenity). The product wording reads naturally as
"Pool or Sauna": any of the selected amenities.

ADR-0003 was written first; on re-reading the brief against the intended UI (a multi-select of amenities),
AND would make each selected amenity shrink the list toward empty, which is surprising for a typeahead filter.

## Options

| Option                           | Pros                                                      | Cons                                                       |
| -------------------------------- | --------------------------------------------------------- | ---------------------------------------------------------- |
| AND (all of)                     | Each extra filter narrows the list                        | Does not match the brief's "Pool or Sauna" wording         |
| **OR (any of)**                  | Matches the brief; one `EXISTS ... IN (...)`, simpler SQL | An extra filter widens the list                            |
| `match=all\|any` query parameter | Covers both readings                                      | More API surface, more tests, cursor must include the mode |

## Decision

OR: a facility matches when it has **at least one** of the requested amenities. Implemented as a single
`EXISTS` over `facility_amenities` joined to `amenities` with `a.name IN (...)`.

## Consequences

- The SQL is simpler and uses one subquery regardless of how many amenities are requested.
- Results grow as amenities are added. Clients that need "all of" must filter client-side.
- Unknown amenities are still a 400. Duplicates are still ignored. The cursor fingerprint is unchanged
  (the sorted amenity list still identifies the query).
- If product later needs both modes, add `match=all|any` (default `any`) in a new ADR.
