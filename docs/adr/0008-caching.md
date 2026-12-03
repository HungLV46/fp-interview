# ADR-0008: Caching — token verification first, HTTP caching second, no query cache yet

- **Status:** Accepted; amended by ADR-0012
- **Date:** 2026-12-03

## Context

The largest latency in the request path is the mock verify (100–500 ms), not the search.

## Decision

1. **Token verification cache** (ADR-0007). Biggest win; hit ratio exported as `auth_token_cache_lookups_total`.
2. **HTTP caching:** `Cache-Control: private` (authenticated data must not sit in shared caches):
   search 30 s, details 300 s. Planned: weak `ETag` on details from `updated_at` → `304`.
3. **Amenity list** cached in-process for 60 s (read on every filtered search).
4. **No query-result cache.** With an indexed search in single-digit ms, an LRU adds invalidation complexity
   for little gain; typeahead queries have a long tail with low repeat rate. Revisit with production metrics.

## Consequences

- Multi-replica: caches are per replica. Token cache misses cost one verify per replica per token, acceptable.
  A shared Redis cache is the next step only if token verification becomes a bottleneck.
- Invalidation: data changes are visible after at most the `max-age` above.
