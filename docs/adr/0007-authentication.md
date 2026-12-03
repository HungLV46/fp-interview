# ADR-0007: Wrap the mock behind a TokenVerifier port

- **Status:** Accepted; amended by ADR-0012
- **Date:** 2026-12-03

## Context

The challenge's `verifyToken` decodes base64 and returns `any`: **no signature check, no `exp` check**, and a
random 100–500 ms delay. `exp` is in milliseconds (JWT uses seconds).

## Decision

- Port `TokenVerifier.verify(token) → AuthenticatedUser`.
- `MockTokenVerifier`: rejects expired tokens _before_ the slow call, validates the returned user with zod.
- `CachingTokenVerifier` decorator: SHA-256(token) → user, TTL = min(config, exp − now), single-flight,
  failures not cached.
- Global `AuthGuard` (fail closed; `@Public()` opt-out for health, docs, metrics). Every 401 carries
  `WWW-Authenticate: Bearer` (RFC 6750).
- The vendored mock is byte-for-byte (one `@ts-nocheck` header line), integrity-tested.

## Consequences

- Token revocation is delayed by up to `AUTH_CACHE_TTL_MS` (default 5 min). Acceptable for read-only search;
  shorten or add a revocation list if writes are added.
- Authorization by membership tier is not required today; if it becomes one, it lives in the service layer.
