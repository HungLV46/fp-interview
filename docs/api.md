# API

Interactive reference: **`/docs`** (Scalar) · machine-readable: **`/openapi.json`** (OpenAPI 3.1, generated
from the zod schemas the server validates with).

## Endpoints

| Method | Path                                          | Auth   | Purpose                                             |
| ------ | --------------------------------------------- | ------ | --------------------------------------------------- |
| GET    | `/v1/facilities?q=&amenities=&limit=&cursor=` | Bearer | Search (typeahead) / browse                         |
| GET    | `/v1/facilities/{id}`                         | Bearer | Details                                             |
| GET    | `/v1/amenities`                               | Bearer | Valid amenity filter values                         |
| POST   | `/v1/auth/login`                              | —      | Mock token (only if `AUTH_MOCK_LOGIN_ENABLED=true`) |
| GET    | `/health/live`, `/health/ready`               | —      | Probes (unversioned, unthrottled)                   |
| GET    | `/metrics`                                    | —      | Prometheus (internal only in production)            |

## Conventions

- **Versioning:** URI (`/v1`). Visible in logs, trivially routable at the gateway, cache-friendly.
  Health/metrics/docs are version-neutral: they describe the process, not the API.
- JSON in camelCase; plural nouns; no verbs in paths.
- **List envelope:** `{ "data": [...], "page": { "limit": 20, "nextCursor": "…" | null, "hasMore": true } }`.
- **Search DTO** is a projection (`id, name, address`): small payloads per keystroke. **Details DTO** is the
  full record.

## Query parameters (`GET /v1/facilities`)

| Param         | Rules                                                                                         |
| ------------- | --------------------------------------------------------------------------------------------- |
| `q`           | optional; trimmed; 1–100 chars                                                                |
| `amenities`   | `Pool,Sauna` or repeated `amenities=Pool&amenities=Sauna`; ≤ 10; exact, case-insensitive; AND |
| `limit`       | 1–100 (default 20; both configurable)                                                         |
| `cursor`      | opaque, from `page.nextCursor`; valid only with the same `q` + `amenities`                    |
| anything else | **400**                                                                                       |

## Status codes

| Code | When                                                                                      |
| ---- | ----------------------------------------------------------------------------------------- |
| 200  | Success                                                                                   |
| 400  | Validation failed (`errors[]` lists fields), unknown param/amenity, bad cursor            |
| 401  | Missing / non-Bearer / malformed / invalid / expired token (`WWW-Authenticate: Bearer …`) |
| 403  | Reserved for future authorization (membership tiers)                                      |
| 404  | Unknown facility or route                                                                 |
| 429  | Rate limited (`Retry-After`)                                                              |
| 500  | Unexpected (no details leaked; see logs by `requestId`)                                   |
| 501  | Search not implemented yet (scaffold stage)                                               |
| 503  | Dependency unavailable; readiness not ready / draining                                    |

## Error format (RFC 9457)

```json
{
  "type": "/problems/validation_failed",
  "title": "Bad Request",
  "status": 400,
  "detail": "The request is invalid.",
  "instance": "/v1/facilities?limit=0",
  "code": "validation_failed",
  "requestId": "5f0c3f0e-…",
  "errors": [{ "path": "limit", "message": "Too small: expected number to be >=1" }]
}
```

## Examples

```bash
TOKEN=$(curl -s -X POST localhost:3000/v1/auth/login -H 'content-type: application/json' \
  -d '{"email":"jane@example.com","password":"x"}' | jq -r .accessToken)

curl -s "localhost:3000/v1/facilities?q=city&amenities=Pool,Sauna&limit=5" -H "authorization: Bearer $TOKEN"
curl -s  localhost:3000/v1/facilities/facility-001                         -H "authorization: Bearer $TOKEN"
```
