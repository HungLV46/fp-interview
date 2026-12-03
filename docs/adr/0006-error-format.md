# ADR-0006: RFC 9457 Problem Details for every error

- **Status:** Accepted
- **Date:** 2026-12-03

## Context

Clients need one predictable error shape for validation, auth, not-found, rate limits and server faults,
including errors raised by the framework itself (unknown route, malformed JSON, body too large).

## Options

`{ error: { code, message } }` (custom) vs **RFC 9457** `application/problem+json` (successor of RFC 7807).

## Decision

RFC 9457 with extensions `code` (stable, machine-readable), `requestId` (correlates with logs) and `errors[]`
(field issues on 400). One `@Catch()` filter; one pure mapping function `toProblemResponse()` from any thrown
value. Services throw framework-free domain errors (`ValidationError`, `NotFoundError`, `UnauthenticatedError`,
`DependencyUnavailableError`). 5xx responses never echo messages or stack traces; they are logged with the request id.

## Consequences

- Health endpoints are the deliberate exception: `/health/ready` returns its normal status body with HTTP 503,
  because probes read it as state, not as an error.
