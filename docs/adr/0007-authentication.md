# ADR-0007: Wrap the mock behind a TokenVerifier port; JWKS in production

- **Status:** Accepted
- **Date:** 2026-12-03

## Context

The challenge's `verifyToken` decodes base64 and returns `any`: **no signature check, no `exp` check**, and a
random 100–500 ms delay. `exp` is in milliseconds (JWT uses seconds).

## Decision

- Port `TokenVerifier.verify(token) → AuthenticatedUser`.
- `MockTokenVerifier`: rejects expired tokens _before_ the slow call, validates the returned user with zod.
- `CachingTokenVerifier` decorator: SHA-256(token) → user, TTL = min(config, exp − now), single-flight,
  failures not cached.
- Global `AuthGuard` (fail closed; `@Public()` opt-out for health, docs, metrics, login). Every 401 carries
  `WWW-Authenticate: Bearer` (RFC 6750).
- `POST /v1/auth/login` wraps the mock for reviewers; mounted only when `AUTH_MOCK_LOGIN_ENABLED=true`.
- The vendored mock is byte-for-byte (one `@ts-nocheck` header line), integrity-tested.

## Production

`JwksTokenVerifier`: verify RS256/ES256 signatures against the IdP's JWKS (cached, rotated by `kid`), check
`iss`, `aud`, `exp`, `nbf` with ≤ 60 s clock skew. The API never sees passwords; login moves to the IdP (OIDC).

## Consequences

- Token revocation is delayed by up to `AUTH_CACHE_TTL_MS` (default 5 min). Acceptable for read-only search;
  shorten or add a revocation list if writes are added.
- Authorization by membership tier is not required today; if it becomes one, it lives in the service layer.
