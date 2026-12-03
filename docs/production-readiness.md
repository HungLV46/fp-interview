# Production readiness

## In place

| Area          | What                                                                                                                                                                                                                                                           |
| ------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Config        | zod-validated env at boot (fail fast), `.env.example`, no secrets in repo                                                                                                                                                                                      |
| Security      | Global fail-closed auth, RFC 6750 challenges, exp enforced, helmet (strict CSP), CORS allowlist, body/param/header limits, request timeout, no internals in errors, credential redaction in logs, strict input schemas, pnpm install scripts denied by default |
| Errors        | RFC 9457 everywhere, incl. framework errors                                                                                                                                                                                                                    |
| Observability | pino JSON logs with request id + user id, access log by route template, Prometheus RED metrics + auth cache hit ratio + process metrics                                                                                                                        |
| Health        | `/health/live` (no deps), `/health/ready` (DB + schema version + draining), unversioned, unauthenticated                                                                                                                                                       |
| Lifecycle     | SIGTERM → readiness 503 → drain → close pool; forced exit after `SHUTDOWN_TIMEOUT_MS`; fatal handlers exit for restart                                                                                                                                         |
| Rate limiting | per user / IP, separate search budget, 429 + Retry-After                                                                                                                                                                                                       |
| Delivery      | multi-stage non-root image, tini, HEALTHCHECK, Compose stack, CI (format, lint, typecheck, tests + coverage, build, audit, docker build), Dependabot                                                                                                           |
| Data          | migrations as a one-shot job, idempotent import, DB constraints mirror API validation                                                                                                                                                                          |

## Missing — prioritized roadmap

- Database workflow (migrations, seeds, rollback policy): [database.md](database.md)

**Now (this submission)**

1. Search query + keyset pagination + ranking tests (ADR-0003/0005).
2. Benchmarks at 10k/100k/1M; record p95 and req/s; tune indexes from `EXPLAIN ANALYZE`.
3. ETag/`304` on details; contract test validating responses against `/openapi.json`.

**Next**

- JWKS verifier against a real IdP; disable mock login.
- Redis throttler storage; `/metrics` on an internal port.
- OpenTelemetry tracing (HTTP + pg auto-instrumentation) → OTLP collector.
- SLOs: 99.9% availability (30 d); search p95 < 100 ms end-to-end. Alerts on burn rate, 5xx ratio, p95,
  readiness flaps, DB pool saturation, auth cache hit ratio drop.

**Later**

- Read replicas + PgBouncer; OpenSearch adapter if typo tolerance/synonyms are needed (CDC fed).
- Geo search (`near`, `radius`) on the existing GiST index.
- Admin/ingestion API with zero-downtime reindex (build new index or table, swap atomically).

## What breaks first under load, and how we'd see it

1. **DB pool saturation** on broad 1–2 char queries → p95 climbs, `statement_timeout` 5xx. Watch pool wait
   time, slow-query log; fix with min-length/prefix-only strategy for short queries, read replicas.
2. **Auth verify on cold cache** (deploys, many new users) → p95 spikes on 1st request per token. Watch the cache
   hit ratio.
3. **Event loop** (JSON serialization of large pages) → limit caps payloads; watch event-loop lag (default metrics).
