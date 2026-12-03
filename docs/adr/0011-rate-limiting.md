# ADR-0011: Per-user rate limiting after auth; edge protection before it

- **Status:** Accepted
- **Date:** 2026-12-03

## Decision

- `@nestjs/throttler`, guard registered **after** `AuthGuard`: key = `user:<id>`, falling back to `ip:<addr>`
  for anonymous routes (login). Per-user keys are fair behind NAT/corporate proxies.
- Two policies: `search` (default 300/min, typeahead is bursty) and `default` (120/min). A route belongs to
  exactly one via `@SearchRateLimit()`.
- `429` problem + `Retry-After`. Health, metrics and docs are exempt.
- `TRUST_PROXY=true` behind a load balancer so `request.ip` is the client.

## Not done (deliberately)

- **Pre-auth flood protection** (invalid tokens) belongs at the edge (WAF / API gateway). Invalid tokens are
  cheap here (the mock's delay is a timer, not CPU) and are never cached.
- **Distributed counters.** In-memory storage means N replicas allow N × limit. Production: Redis
  `ThrottlerStorage` (one provider change).
- IETF `RateLimit-*` headers: throttler emits `X-RateLimit-*`; standardize when the draft is final.
