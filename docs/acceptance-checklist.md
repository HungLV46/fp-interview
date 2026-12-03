# Acceptance Checklist — Facility Search API

**Scope:** Option 1 of the FP web challenge (`fp-web-challenge/facility-search-api`).
**Time budget:** about 2 days.
**Goal:** Show the whole picture: requirements, architecture, trade-offs and production readiness. The feature set does not have to be complete. When something is deliberately left out, write that down as a decision. Don't leave a gap with no explanation.

**Grading lens (from the brief):** problem-solving approach, coding style, architectural decisions, production-readiness considerations. You must be able to explain every line.

**Structure:** Loosely follows SWEBOK v4: Requirements → Design → Construction → Testing → Operations → Communication.

Each section ends with **Evidence**. This is what a reviewer should be able to open to confirm the box is ticked.

---

## 0. Definition of Done (the whole submission)

- [ ] A fresh clone runs with at most 3 documented commands (`install`, `start`, `test`). `docker compose up` works as an alternative.
- [ ] Every core requirement works and has tests.
- [ ] Each stretch goal is in one of three states: **done properly**, **designed but not built** (an ADR or note exists), or **deliberately skipped** (the reason is written down).
- [ ] The `docs/` folder explains _why_, not only _what_: architecture, ADRs, trade-offs and a production roadmap.
- [ ] CI is green: lint, typecheck, tests and build.
- [ ] Nothing in the repo would embarrass you in a code review: no dead code, no stray `console.log`, no commented-out blocks, no `any` without a reason.

---

## 1. Requirements analysis

### 1.1 Functional (from the brief)

- [ ] **FR-1 Search by name.** Partial, real-time matching: `City` → "City Fitness Central".
- [ ] **FR-2 Search result shape.** Each result has at least `name` and `address`, plus `id` so the client can open the details.
- [ ] **FR-3 Facility details by ID.** Returns `name`, `address`, `facilities` (the amenities list) and `location { latitude, longitude }`.
- [ ] **FR-4 Secure.** Both endpoints require a valid bearer token, checked with `assets/auth.ts`.
- [ ] **FR-5 TypeScript.** The whole codebase is TypeScript.

### 1.2 Non-functional

- [ ] **NFR-1 Performance.** Search stays fast at **100,000+ facilities**. Measure first, then set the target with its conditions: _p95 ≤ X ms and ≥ Y requests/s at concurrency C, N = 100k, warm process, auth cache hit._
  - **p95:** averages hide the slow keystrokes users notice.
  - **Budget:** ~100 ms feels instant, minus ~20–50 ms network, leaves **≤ ~50 ms for the server**.
  - **Throughput:** Node runs on one thread, so a 5 ms scan caps at ~200 requests/s per core even if it passes the latency target.
  - **Auth:** the mock adds 100–500 ms, so report cache hit and miss separately.
- [ ] **NFR-2 Reliability.** Bad input never crashes the process. Every error has a predictable status and shape.
- [ ] **NFR-3 Security.** Least exposure: no stack traces, no internal details, safe headers, bounded input sizes.
- [ ] **NFR-4 Operability.** Health checks, structured logs, metrics and config through the environment.
- [ ] **NFR-5 Maintainability.** Layered design, so the storage or search engine can be swapped without touching HTTP code.

### 1.3 Ambiguities resolved (write each down as an assumption)

- [ ] What does "real-time" mean? Typeahead as you type, so the API supports low latency, small pages and debounce-friendly behaviour. It does **not** mean push or WebSocket.
- [ ] Match semantics: prefix, substring or word-prefix? Fuzzy or typo-tolerant? Case- and accent-insensitive?
- [ ] Ranking: how results are ordered (exact > prefix > word-prefix > substring, then alphabetical) and why.
- [ ] Empty or too-short `q`: return `400`, return everything paginated, or set a minimum length (e.g. 2 characters)?
- [ ] Should search also match address or suburb? Decide and document it, even if the answer is "name only, per the brief".
- [ ] Authorization vs authentication: do membership tiers (`basic | premium | elite`) restrict which facilities a user sees? Probably not for now, but name it as a future concern.
- [ ] Data freshness: is the data static at startup, or does it need reload or ingestion? Name it as a future concern.

### 1.4 Data observations (show you looked)

- [ ] 100 records, all with the same shape: `id, name, address, location, facilities`.
- [ ] 31 distinct amenities. Some overlap as substrings (`Pool` vs `Olympic Pool`), so amenity filtering must use **exact** values.
- [ ] `address` is a single free-text string (street, suburb, state, postcode). Decide whether to parse it into structured fields.
- [ ] There is no `updatedAt` or version field. This affects caching and ETag strategy.
- [ ] Gaps in `assets/auth.ts`: `verifyToken` does **not** check the signature or `exp`, and it adds a random 100–500 ms delay.

**Evidence:** `docs/requirements.md`, or a Requirements and Assumptions section in the README.

---

## 2. API design (the contract)

### 2.1 Resources and endpoints

- [ ] `GET /v1/facilities?q=&amenities=&limit=&cursor=`: search or list
- [ ] `GET /v1/facilities/:id`: details
- [ ] `POST /v1/auth/login`: wraps the mock `login`, so a reviewer can get a token
- [ ] `GET /health/live` and `GET /health/ready` (or `/livez` and `/readyz`): **no auth, no rate limit, outside `/v1`** (see 6.3 for why)
- [ ] `GET /docs` and `/openapi.json`: API documentation
- [ ] Optional: `GET /v1/amenities` returns the allowed amenity values. This helps clients build filters and enables validation.

### 2.2 Conventions

- [ ] Versioning strategy (URL `/v1` vs header) is chosen and justified.
- [ ] Consistent naming (camelCase JSON), plural resources and nouns, not verbs.
- [ ] A **list response envelope**: `{ data: [...], page: { limit, nextCursor, total? } }`.
- [ ] The **search result DTO** is a small projection (`id, name, address`). The **details DTO** is the full record. The difference is justified by payload size and typeahead speed.
- [ ] A **single error format**, e.g. RFC 7807 `application/problem+json` (`type, title, status, detail, instance`) or `{ error: { code, message, details } }`. It is used everywhere, including 404 for unknown routes and errors thrown by the framework.
- [ ] Status code table: `200`, `400` (validation), `401` (missing, invalid or expired token), `403` (reserved), `404`, `429`, `500`, `503` (not ready).
- [ ] Query parameter rules: `q` from 1 to N characters (e.g. 100), `limit` with a default (20) and a max (100). `amenities` is comma-separated or repeated, and AND/OR semantics are documented.
- [ ] Unknown query parameters are either ignored or rejected. The choice is documented.

### 2.3 Pagination trade-off (document it)

- [ ] Compared offset/limit (simple, allows jumping to any page, unstable under writes, slow at deep offsets in a DB) with cursor/keyset (stable and scalable, no jumping to arbitrary pages).
- [ ] Decision and reason recorded. The cursor is opaque (base64) and tied to the query and sort order.
- [ ] Whether to return `total` is decided: it is expensive in real DBs. Options are an approximate count, no count, or a `hasMore` flag.

### 2.4 Contract-first

- [ ] The OpenAPI 3.1 spec is the source of truth. It is either generated from the validation schemas (zod-to-openapi or TypeBox) or written by hand and validated against responses in tests.
- [ ] The spec includes examples, error responses and the bearer security scheme.

**Evidence:** `openapi.yaml` or the generated spec, `docs/api.md`, Swagger UI at `/docs`.

---

## 3. Architecture and design

### 3.1 High-level architecture

- [ ] A diagram (Mermaid in markdown) of the current solution: client → API (middleware chain) → service → repository → in-memory index ← loaded from JSON.
- [ ] A diagram of the **target production architecture**: LB/API gateway → stateless API replicas → search engine (OpenSearch or Postgres + `pg_trgm`/PostGIS) → primary DB; Redis for cache and rate limiting; IdP for auth; an observability stack.
- [ ] A short explanation of how the code evolves from the current design to the target _without rewrites_. The ports-and-adapters seams make this possible.

### 3.2 Layering and module boundaries

- [ ] **HTTP layer** (routes, controllers): parse and validate the request, call a service, map the result to a DTO. No business logic here.
- [ ] **Service layer:** use cases (`searchFacilities`, `getFacility`). It knows nothing about the framework.
- [ ] **Domain model** is kept separate from the **DTOs**, so the API never leaks the storage shape.
- [ ] The folder structure follows these layers, or a feature-sliced `modules/facilities` layout. The choice is justified.

### 3.2a Ports and adapters (lightweight: only where swapping is realistic)

**Why:** fast, predictable tests (no mock auth delay), a scaling path that means adding an adapter instead of rewriting, and a place to add expiry checks and caching around the mock.

- [ ] **Exactly two ports**, where swapping is realistic:
  - `FacilitySearch` (`search`, `findById`): `InMemoryFacilitySearch` now; Postgres/OpenSearch designed only.
  - `TokenVerifier` (`verify`): `MockTokenVerifier` (adds the `exp` check) + `CachingTokenVerifier` decorator; JWKS designed only.
- [ ] Port methods are `async` even in memory, so the contract survives a DB.
- [ ] Services depend only on ports. `buildApp(deps)` wires everything, and tests inject fakes there.
- [ ] **Deliberately not done:** no DI container, no use-case classes, no ports for logger/config/clock. Over-engineering is penalised too.

**Sketch:**

```
src/
  domain/        facility.ts, ports.ts            # types + FacilitySearch, TokenVerifier
  services/      facility-service.ts              # depends on ports only
  adapters/      in-memory-facility-search.ts, mock-token-verifier.ts, caching-token-verifier.ts
  http/          routes, controllers, middleware, error-handler
  app.ts         buildApp(deps)                   # composition root
  server.ts      load config, build adapters, listen, graceful shutdown
```

### 3.3 Search design (the core technical question)

- [ ] Options compared in an ADR:
  | Option                                               | Pros                             | Cons                                                  |
  | ---------------------------------------------------- | -------------------------------- | ----------------------------------------------------- |
  | Linear scan with `includes()`                        | Trivial, correct                 | O(N·L) per request; doesn't meet 100k+ at scale       |
  | Sorted array + binary search (prefix)                | O(log N), low memory             | Prefix only; no word-prefix or substring matching     |
  | Trie / word-prefix inverted index                    | Fast typeahead, word-prefix      | Uses more memory; substring needs more work           |
  | N-gram (trigram) inverted index                      | Substring and fuzzy-ish matching | More memory, needs candidate verification and ranking |
  | Library (FlexSearch, MiniSearch, Fuse.js)            | Fast to build, feature-rich      | Black box, harder to explain, adds a dependency       |
  | Postgres `pg_trgm` / `ILIKE` + GIN                   | Real DB, durable                 | Needs infrastructure                                  |
  | OpenSearch / Elasticsearch / Typesense / Meilisearch | Built for search, scales         | Operational cost; too much for this data size         |
- [ ] **Decision for the exercise:** an in-memory index built at startup, e.g. a normalized word-prefix index plus an n-gram fallback, or a well-justified library. It sits behind the search port.
- [ ] **Decision for production:** a dedicated search engine or `pg_trgm`, and why.
- [ ] Normalization: lowercase, trim, Unicode NFKD with accents removed, punctuation handled (`&`, `'`, `-`). The same normalizer is used at index time and query time.
- [ ] Ranking rules are explicit, deterministic and tested.
- [ ] Complexity analysis written down: build time, memory per 100k records, query time.
- [ ] A **benchmark at several sizes** with synthetic records (a generator script), with the results recorded in docs. See 6.6 for the plan.
- [ ] The amenity filter uses an inverted index (`amenity → Set<id>`). Multiple amenities use set intersection, starting from the smallest set.
- [ ] Optional: geo search (`near=lat,lng&radius=`), designed but not necessarily built. Options: geohash or KD-tree in memory, PostGIS in production.

### 3.4 Architecture Decision Records (ADRs)

Write a short ADR for each decision: Context → Options → Decision → Consequences.

- [ ] ADR-001 Runtime and framework (Express vs Fastify vs NestJS vs Hono): performance, ecosystem, built-in schema validation, familiarity.
- [ ] ADR-002 Validation library (zod vs TypeBox vs class-validator) and how it connects to OpenAPI.
- [ ] ADR-003 Search and index strategy (see 3.3).
- [ ] ADR-004 Data storage: in-memory now, Postgres later. Includes the loading strategy.
- [ ] ADR-005 Pagination style.
- [ ] ADR-006 Error format.
- [ ] ADR-007 Authentication approach: wrap the mock, then a real JWT/JWKS or OIDC provider.
- [ ] ADR-008 Caching strategy.
- [ ] ADR-009 Testing strategy and tools (Vitest/Jest, supertest, k6/autocannon).
- [ ] ADR-010 Packaging and deployment (Docker, platform target).

**Evidence:** `docs/architecture.md`, `docs/adr/*.md`, Mermaid diagrams.

---

## 4. Security

### 4.1 Authentication

- [ ] Bearer token middleware is applied to every `/v1/facilities*` route, and to the router (not to each handler) so no route can be missed.
- [ ] Missing header, wrong scheme, malformed token and verify failure each return `401` with a `WWW-Authenticate: Bearer` header.
- [ ] **Expiry is enforced** even though the mock doesn't check it. The gap is documented.
- [ ] The **signature-check gap** is documented. The production plan: verify JWTs with an IdP's JWKS (RS256/ES256), check `iss`, `aud`, `exp` and `nbf`, allow for clock skew, rotate keys.
- [ ] The cost of the random 100–500 ms verify delay is handled: cache verification results by token hash until `exp`. Measure the difference.
- [ ] The authenticated user is attached to the request context with a typed `req.user`.

### 4.2 Authorization (design-level)

- [ ] Whether membership tier affects access is discussed. Any future RBAC/ABAC check has an obvious place to live: the service layer, not the controller.

### 4.3 Hardening

- [ ] Input validation on every parameter: type, length, enum (amenities) and ID format.
- [ ] Regex DoS avoided: never build a `RegExp` from user input without escaping it.
- [ ] Security headers (helmet or the Fastify equivalent). CORS uses an explicit allowlist from config.
- [ ] Body size limits, and request timeouts and header timeouts.
- [ ] Rate limiting (see 6.4) to reduce brute force and scraping.
- [ ] No secrets in the repo. A `.env.example` exists. Config validated at startup.
- [ ] Logs never contain tokens or PII. Authorization headers are redacted.
- [ ] Dependency scanning (`npm audit`, Dependabot or Renovate). The lockfile is committed.
- [ ] Short OWASP API Top 10 review: note how each relevant item is handled (BOLA, broken authentication, unrestricted resource consumption, and so on).

**Evidence:** `src/http/middleware/auth.ts`, tests for each 401 case, the Security section in the docs.

---

## 5. Construction (code quality)

- [ ] TypeScript `strict: true`, plus `noUncheckedIndexedAccess` and `exactOptionalPropertyTypes` where practical.
- [ ] No `any`. `unknown` is narrowed by validation at the system boundaries.
- [ ] Types for runtime data come from schemas (`z.infer`), so there is a single source of truth.
- [ ] Small, pure functions for normalization, ranking and pagination. These are easy to unit test.
- [ ] Errors: domain errors (`NotFoundError`, `ValidationError`) are mapped to HTTP in one place. Handlers don't `try/catch` everywhere.
- [ ] Async errors are always caught. `unhandledRejection` and `uncaughtException` are logged, then the process exits.
- [ ] Consistent naming and file layout. Comments explain _why_, not _what_.
- [ ] ESLint (typescript-eslint, with type-aware rules) and Prettier. Pre-commit hooks (husky + lint-staged) are optional.
- [ ] `package.json` scripts: `dev`, `build`, `start`, `test`, `test:watch`, `test:coverage`, `lint`, `typecheck`, `bench`, `seed:generate`.
- [ ] Node version is pinned (`.nvmrc` / `engines`). The package manager is pinned (`packageManager` field).
- [ ] Small, meaningful commits that show the thinking process.

---

## 6. Production readiness

### 6.1 Configuration

- [ ] 12-factor config from environment variables, validated at boot with zod. The process fails fast on bad config.
- [ ] Configurable values: `PORT`, `LOG_LEVEL`, `DATA_SOURCE`/`DATA_PATH`, `CORS_ORIGINS`, `RATE_LIMIT_*`, `CACHE_TTL_*`, `SEARCH_MAX_LIMIT`.

### 6.2 Observability

- [ ] Structured JSON logs (pino) with a request ID (honor an incoming `X-Request-Id` or generate one) and a user ID where known.
- [ ] Access logs record method, route template (not the raw URL), status and latency.
- [ ] Metrics (Prometheus `/metrics` or OpenTelemetry): request rate, errors, p50/p95/p99 latency per route, index size, cache hit ratio.
- [ ] OpenTelemetry tracing hooks, or a design note for them.
- [ ] Proposed SLOs and alerts (e.g. 99.9% availability, search p95 under 100 ms end-to-end).

### 6.3 Health and lifecycle

- [ ] `/health/live` reports that the process is up. `/health/ready` reports that the data is loaded and the index is built (it would also check the DB and search engine in production).
- [ ] **Health paths are not versioned.** Probes and load balancers have the path in their config, and health describes the process, not the API version. No auth, no rate limit, not public in production.
- [ ] The version goes in the body: `{ status, version, commit, uptime }`. A failed readiness check returns `503`.
- [ ] The server does not accept traffic until the index is ready.
- [ ] Graceful shutdown on SIGTERM: stop accepting connections, drain in-flight requests within a timeout, then exit.
- [ ] Startup data validation: invalid records fail the boot, or are logged and skipped. The choice is documented.

### 6.4 Rate limiting

- [ ] Rate limited per user (token subject), falling back to IP. Returns `429` with `Retry-After` and `RateLimit-*` headers.
- [ ] In-memory store for the exercise. Redis-backed store for multiple replicas; this is a documented trade-off.
- [ ] Search gets a different limit than details, because typeahead traffic is bursty.

### 6.5 Caching

- [ ] **Token verification cache.** This gives the biggest latency win here.
- [ ] **Response caching:** `Cache-Control: private, max-age=…` because the data is authenticated, plus `ETag` / `If-None-Match` on details, returning `304`.
- [ ] Optional: LRU cache for popular normalized queries. Its cost-benefit versus an index that is already fast is discussed honestly.
- [ ] Invalidation is explained: data version or hash at load time, short TTLs, and Redis or CDN in production.

### 6.6 Performance and scalability

- [ ] **Benchmark at 10k, 100k and 1M.** 100k is pass/fail, 1M shows headroom and where in-process breaks, and the three together show how latency grows.
- [ ] At each size, record build time, memory, search latency without HTTP, and HTTP p95 and requests/s (autocannon or k6).
- [ ] Use realistic synthetic data (common words like "Fitness" and "Gym"), not copies of the 100 sample records.
- [ ] Include worst-case queries (`a`, `fit`, no match, max length, broad amenity filters) and a linear-scan baseline.
- [ ] Response compression (gzip/br) where it is worth it. Payloads kept small with projections.
- [ ] The API is stateless, so it scales horizontally. The in-memory index is per replica, and the trade-offs of that are noted: memory duplication and data consistency on reload.
- [ ] Event-loop safety: index building is not done per request. For very large datasets, consider a worker thread or a prebuilt index.

### 6.7 Data lifecycle (design-level)

- [ ] How facilities get into the system in production: an admin API, CDC or ETL, then reindexing.
- [ ] Zero-downtime reindex: build the new index, then swap it atomically (blue/green index or alias swap in OpenSearch).
- [ ] Postgres schema sketch: `facilities`, `amenities`, `facility_amenities`, with GIN trigram and PostGIS indexes.

### 6.8 Delivery

- [ ] Multi-stage `Dockerfile`: small runtime image, non-root user, `HEALTHCHECK`, and `NODE_ENV=production`.
- [ ] `docker-compose.yml` for local runs. Optional Postgres or Redis profiles if they are designed.
- [ ] CI pipeline (GitHub Actions): install with cache → lint → typecheck → test with coverage → build → Docker build. Security audit optional.
- [ ] A short deployment note: target platform (ECS/Kubernetes/Cloud Run), environments, rollout and rollback, secrets management.

**Evidence:** `Dockerfile`, `.github/workflows/ci.yml`, `docs/production-readiness.md`, benchmark results.

---

## 7. Testing and verification

- [ ] **Test strategy doc:** the test pyramid, what is tested at which level, and what is deliberately not tested.
- [ ] **Unit:** normalizer, ranking, index build and query (prefix, substring, case, accents, special characters), amenity intersection, pagination cursor encode/decode, error mapping.
- [ ] **Integration (HTTP):** each endpoint × {200, 400, 401, 404, 429}, plus the error shape, the envelope shape and headers (ETag, Retry-After, security headers).
- [ ] **Auth:** valid, missing, malformed, wrong scheme and expired tokens. The verifier is injected or faked, so tests are deterministic and fast.
- [ ] **Contract:** responses are validated against the OpenAPI spec.
- [ ] **Edge cases:** empty `q`, a very long `q`, unicode and emoji, regex characters (`.*+?`), `limit=0`, a negative or very large `limit`, a tampered cursor, unknown amenities, duplicate amenities.
- [ ] **Property-based tests** (fast-check), optional: every result contains the normalized query, results are sorted deterministically, pagination never repeats or skips a result.
- [ ] **Performance:** a benchmark script plus a load test at 10k, 100k and 1M (see 6.6), with the results committed. Run them on demand, not in the default `npm test`.
- [ ] Coverage reported with a meaningful threshold (e.g. 80% or more on domain and service code). The number is not gamed.
- [ ] All tests run with one command, need no network, and are not flaky.

**Evidence:** `tests/` or co-located `*.test.ts` files, the CI run, coverage output, `bench/` results.

---

## 8. Stretch goals, each a done / designed / skipped decision

| Goal              | Minimum to count as "done"                                        | If not built, document                 |
| ----------------- | ----------------------------------------------------------------- | -------------------------------------- |
| Amenity filter    | Exact, case-insensitive, AND semantics, inverted index, tests     | Semantics and index design             |
| Pagination        | Default and max limit, cursor or offset with justification, tests | Chosen scheme and reason               |
| Health check      | Separate live and ready endpoints, no auth                        | — (cheap, do it)                       |
| OpenAPI           | Spec matches the code, served at `/docs`                          | — (high value, do it)                  |
| Rate limiting     | 429 + headers, per-user key, configurable                         | Redis plan for multiple replicas       |
| Caching           | Token-verify cache, ETag on details                               | Query cache cost-benefit, invalidation |
| Extra: geo search | `near` + `radius` with a distance sort                            | In-memory vs PostGIS design            |

---

## 9. Documentation and communication

- [ ] **README** (one-page entry point): what this is, quick start, how to get a token, example `curl` commands, how to test and benchmark, and links into `docs/`.
- [ ] `docs/architecture.md`: diagrams for the current and target designs, layers, request flow.
- [ ] `docs/adr/`: decisions with their alternatives and consequences.
- [ ] `docs/api.md` or OpenAPI: endpoints, examples, errors.
- [ ] `docs/production-readiness.md`: what's in place, what's missing, and a prioritized roadmap (now / next / later).
- [ ] `docs/trade-offs.md`, or a section that lists the deliberate shortcuts honestly, with what would change in production.
- [ ] Assumptions and open questions you would ask the product owner.
- [ ] Notes on AI usage, optional: how it was used, and confirmation that you own and understand the result.

---

## 10. Interview readiness

- [ ] Can walk through one request end to end (middleware → controller → service → index → DTO → response).
- [ ] Can explain the search algorithm's complexity and memory use, and justify the 100k claim with numbers.
- [ ] Can defend the latency budget and p95, unversioned health paths, and the two-port scope.
- [ ] Can argue each ADR in both directions: why not the alternative?
- [ ] Can describe the scaling path at 10×, 100× and 1000× (data size, traffic, regions).
- [ ] Can describe what breaks first under load and how you would detect it (metrics and alerts).
- [ ] Can explain the security gaps in the mock auth and the real replacement.
- [ ] Can say what you would do with one more week.
