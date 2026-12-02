# ADR-0008: Caching: token verification and amenity list in-process, private HTTP caching, no query cache

- **Status:** Accepted
- **Date:** 2026-12-03

## Context

The largest latency in the request path is the mock token verify (100-500 ms), not the indexed search.

## Options

| Option                         | Pros                                  | Cons                                              |
| ------------------------------ | ------------------------------------- | ------------------------------------------------- |
| No caching                     | Simplest                              | Every request pays the verify latency             |
| **Targeted in-process caches** | Removes the dominant cost, zero infra | Per-replica; revocation delayed up to the TTL     |
| Query-result cache (LRU/Redis) | Fewer DB reads                        | Invalidation complexity; typeahead has low repeat |

## Decision

1. **Token verification cache** (`CachingTokenVerifier`, `AUTH_CACHE_TTL_MS`, default 5 min).
2. **HTTP caching:** `Cache-Control: private` (authenticated data must not sit in shared caches): search 30 s,
   details 300 s. Health and metrics are `no-store`.
3. **Amenity list** cached in-process for 60 s (read on every filtered search). A failed load is not cached.
4. **No query-result cache.** Revisit with production metrics.

## Consequences

- Caches are per replica. A token cache miss costs one verify per replica per token. A shared Redis cache is the
  next step only if verification becomes a bottleneck.
- Revocation is delayed by up to the token TTL; data changes are visible after at most the `max-age` above.
