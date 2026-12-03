# ADR-0001: NestJS 12 on Fastify, Node 22 LTS

- **Status:** Accepted
- **Date:** 2026-12-03

## Context

A production-style HTTP API with auth, validation, rate limiting, health, metrics and docs, built in ~2 days
and defended line-by-line in an interview. Search latency matters (typeahead), so per-request framework
overhead matters too.

## Options

| Option                       | Pros                                                                                                           | Cons                                                       |
| ---------------------------- | -------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| Express                      | Ubiquitous, minimal                                                                                            | Slowest router/serializer; everything hand-assembled       |
| Fastify                      | Fast, schema-aware, mature hooks                                                                               | Structure/DI left to us                                    |
| **NestJS + Fastify adapter** | Modules, DI, guards/pipes/filters give named places for cross-cutting concerns; Fastify performance underneath | Decorators + DI container add concepts; heavier cold start |
| Hono                         | Very fast, edge-ready                                                                                          | Smaller server-side ecosystem; less familiar to reviewers  |

## Decision

NestJS 12 with `@nestjs/platform-fastify`, Node 22 LTS (pinned in `.nvmrc`/`engines`), TypeScript 6.0
(TS 7 is out, but the Nest CLI, `typescript-eslint` and `@nestjs/swagger` peer ranges stop at 6.0).

## Consequences

- Cross-cutting concerns have one obvious home each: `AuthGuard`, `RateLimitGuard` (APP_GUARD),
  `ProblemDetailsFilter` (APP_FILTER), `ZodValidationPipe`.
- Nest's DI container replaces the hand-written `buildApp(deps)` composition root in the original checklist
  sketch. Tests swap adapters with `overrideProvider(...)`. Ports are abstract classes so they double as DI
  tokens; adapters stay framework-free plain classes built by `useFactory`.
- Raw Fastify hooks (not Nest interceptors) are used for access logs/metrics, because interceptors don't
  see guard rejections (401/429) or unknown routes (404).
- Fastify-specific gotchas are contained in `app.factory.ts` (e.g. Scalar docs handler, keep-alive timeout).
