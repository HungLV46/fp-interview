# ADR-0009: Vitest + SWC, Testcontainers Postgres, in-process HTTP

- **Status:** Accepted
- **Date:** 2026-12-03

## Decision

- **Vitest 5** with `unplugin-swc` (Nest DI needs `emitDecoratorMetadata`, which esbuild/oxc don't emit).
  Two projects: `unit` (`src/**/*.spec.ts`, no I/O) and `integration` (`test/**/*.test.ts`).
- **Real Postgres via Testcontainers**, same image as Compose. One container per run, migrated once into a
  template DB; each test file clones it (`CREATE DATABASE … TEMPLATE`), so files are isolated and parallel.
  It already caught a PG 18 migration bug a mock would have hidden.
- **HTTP via `app.inject()`**: the real module graph, plugins and filters, no port, no network.
- **Auth faked** (`FakeTokenVerifier`) for speed and determinism; one e2e test uses the real vendored mock.
- **fast-check** for invariants (cursor round-trip; planned: pagination never skips/repeats, ranking order).
- **autocannon** benchmarks run on demand, not in `pnpm test`.

## Consequences

- Integration tests need Docker (available on GitHub-hosted runners). Unit tests run anywhere in < 1 s.
