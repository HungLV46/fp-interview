# Agent instructions

Facility Search API: NestJS 12 on Fastify, PostgreSQL 18 through Kysely, zod 4, Vitest. Read `README.md` for the
overview and `docs/architecture.md` for module rules. Decisions and their reasons are in `docs/adr/`. Follow them,
and write a new ADR (from `docs/adr/0000-template.md`) before changing one.

## Verify every change

```bash
pnpm format:check && pnpm lint && pnpm typecheck && pnpm test
```

- `pnpm test:unit` is the fast loop (no I/O). `pnpm test` also runs the integration tests, which start Postgres with
  Testcontainers, so **Docker must be running**. If it is not, say so; don't skip or delete the tests.
- CI also enforces 80% coverage (`pnpm test:coverage`). New code comes with tests.
- Use `pnpm`, never npm or yarn. Node 22 (`.nvmrc`).

## Rules the code does not make obvious

**Architecture**

- `modules/<feature>/domain/` imports nothing from Nest or Kysely. `application/` depends on ports only. `http/` never
  touches the database. Adapters are plain classes built in the module's factory.
- Services throw domain errors from `src/common/errors/domain-errors.ts` (`ValidationError`, `NotFoundError`,
  `UnauthenticatedError`, `DependencyUnavailableError`), never Nest `HttpException`s. `ProblemDetailsFilter` turns
  every error into RFC 9457 problem+json. 5xx responses must never include messages or stack traces.
- Log through `nestjs-pino` (`PinoLogger` or Nest's `Logger`, which it backs). `console` is a lint error outside
  `scripts/` and `bench/`.

**HTTP**

- Auth is global and fails closed. Only health, docs and metrics are `@Public()`. Don't add `@Public()` to
  anything that returns facility data.
- Request and response schemas are zod (`http/*.schemas.ts`). They are also the source of the OpenAPI document:
  don't add `@nestjs/swagger` decorators. A new route must also be registered in `src/openapi/openapi.document.ts`.
- Search routes use `@SearchRateLimit()`. Everything else uses the default policy.
- Unknown query parameters are rejected with a 400 (strict schemas). Keep it that way.

**Database**

- A schema change is a **new** migration: `src/infrastructure/database/migrations/<yyyymmddNN>-<name>.ts`, exporting
  `up` and `down` and taking `Kysely<unknown>`. Register it in `migrations/index.ts` and update the table types in
  `database.schema.ts`. Never edit a migration that has been committed.
- Migrations must be additive (expand, then contract in a later release) so the previous release keeps working.
- Search text is normalized by `normalizeSearchText()` (`modules/facilities/domain/search-text.ts`, ADR-0006): the
  service normalizes the query, the importer normalizes stored `name_search` / `name_key`. There is no SQL
  normalizer; don't reimplement it in SQL or in the adapter. Build SQL with Kysely or `sql` template tags; never concatenate user input.

**Files to leave alone**

- `src/modules/auth/infrastructure/vendor/mock-auth.ts` is the challenge's file, kept byte-for-byte. A test fails if
  it changes.
- `fp-web-challenge/` is the original brief and assets. Read-only.
- `docs/submission-checklist.md` and `docs/acceptance-checklist.md` are the author's notes. Tick boxes only when asked.

**Versions that must stay in sync**

- Postgres image: `docker-compose.yml` and `test/support/postgres-image.ts`.
- pnpm version: `package.json#packageManager` and `PNPM_VERSION` in `Dockerfile`.
- Node version: `.nvmrc`, `package.json#engines` and `NODE_VERSION` in `Dockerfile`.

**Tooling**

- Vitest and the build compile with SWC because Nest dependency injection needs `emitDecoratorMetadata`. Don't
  switch to esbuild or oxc.
- New environment variables go in `src/config/env.schema.ts` and `.env.example`, with a safe default or a
  boot-time failure.

## Current state

Search (`PostgresFacilitySearch.search`) is implemented: prefix match (ADR-0007, which narrows ADR-0003), OR amenity
filter (ADR-0009), keyset pagination (ADR-0005). Extend it test-first; the remaining cases are under "Next" in
`docs/testing-strategy.md`.
