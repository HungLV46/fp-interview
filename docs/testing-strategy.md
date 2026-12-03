# Testing strategy

```
          ▲  bench/ (autocannon, on demand: 10k / 100k / 1M)
         ▲▲▲  e2e with the real vendored mock (1 file, slow on purpose)
       ▲▲▲▲▲▲  integration: real app via app.inject() + real Postgres (Testcontainers)
   ▲▲▲▲▲▲▲▲▲▲▲▲  unit: pure functions, adapters with fakes, no I/O (< 1 s total)
```

| Level           | What                                                                                                                                                                | Where                        |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------- |
| Unit            | config parsing, problem mapping, cursor (property-based), request id, bearer parsing, mock + caching verifiers (fake clock), service rules, vendored-file integrity | `src/**/*.spec.ts`           |
| Integration     | every endpoint × {200, 400, 401, 404}, error shape, headers (security, request id, cache-control), readiness with DB down, importer idempotency, SQL normalizer     | `test/*.test.ts`             |
| E2E (real mock) | login → token → protected route → cache hit                                                                                                                         | `test/mock-auth.e2e.test.ts` |
| Contract        | `/openapi.json` served and lists routes. **Next:** validate every integration response against the document                                                         | `test/facilities.test.ts`    |
| Performance     | latency/throughput per scenario, worst-case queries, linear-scan baseline                                                                                           | `bench/`                     |

## Rules

- One command: `pnpm test` (Docker required for integration; unit alone: `pnpm test:unit`).
- No network beyond the local Docker daemon; no sleeps; time is injected (`now`) where TTLs matter.
- Coverage gate 80% (lines/branches/functions/statements) in CI; not gamed with trivial tests.

## Deliberately not tested

- The vendored mock's internals (only its integration and its integrity).
- Nest/Fastify/Kysely themselves.
- Load tests in CI (noisy on shared runners; run on dedicated hardware, results committed).

## Next (with search implementation)

- Ranking order table tests; prefix/substring/accents/punctuation/regex metacharacters (`.*+?%_\`).
- Property: pages concatenate to the unpaginated result, no repeats/skips; results always contain the normalized query.
- Tampered/foreign cursors, `limit` edges, unknown/duplicate amenities, emoji and very long `q`.
