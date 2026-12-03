# ADR-0012: Scope cuts — no amenities listing, no login route, no location, mock auth only

- **Status:** Accepted
- **Date:** 2026-12-03
- **Amends:** ADR-0004 (PostGIS), ADR-0007 (login route, production verifier), ADR-0008 (amenities
  `Cache-Control`)

## Context

The scaffold had grown past what this submission needs:

- `GET /v1/amenities`, listing the values accepted by the amenity filter.
- `POST /v1/auth/login`, wrapping the mock `login` so a reviewer could get a token. It was mounted only when
  `AUTH_MOCK_LOGIN_ENABLED=true`.
- Facility coordinates: a PostGIS `geography` column with a GiST index, returned by the details endpoint.
- A planned production token verifier against a real identity provider.

Each one adds surface to secure, document, operate and test. The login route was also the only `@Public()`
route that accepts a request body.

## Options

| Option          | Pros                                                           | Cons                                                    |
| --------------- | -------------------------------------------------------------- | ------------------------------------------------------- |
| Keep everything | Closer to the brief's details list; easy tokens                | More surface; PostGIS image; auth work beyond the brief |
| Cut all four    | Smaller API, plain Postgres image, nothing public takes a body | Details omit coordinates; tokens come from a CLI script |

## Decision

Cut all four:

- Remove both routes, their schemas, their OpenAPI entries and the `AUTH_MOCK_LOGIN_ENABLED` setting.
  `pnpm auth:token` prints a token from the vendored mock's `login()`.
- Details return `id`, `name`, `address` and `amenities`. The importer ignores source fields it does not store.
  The schema uses plain `postgres:18-alpine`, without PostGIS.
- The challenge's mock, behind `TokenVerifier` and `CachingTokenVerifier`, is the only authentication.

The initial migration was edited in place rather than followed by a dropping migration: nothing had been
released, so no database depends on the old schema. Existing local databases need `docker compose down -v` or
`pnpm db:reset`.

The amenity filter on search is unchanged.

## Consequences

- Only health, docs and metrics are `@Public()`.
- Clients learn valid amenity names from facility details, or from the `400` that names an unknown one.
- Getting a token needs `pnpm install` on the host, not only Docker.
- The real-mock e2e test calls the vendored `login()` directly instead of going through HTTP.
