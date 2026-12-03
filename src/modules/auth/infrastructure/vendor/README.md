# Vendored: challenge mock auth

`mock-auth.ts` is `fp-web-challenge/facility-search-api/assets/auth.ts` **verbatim**, plus one header line:
`// @ts-nocheck`. The original does not compile under this repo's stricter settings
(`noUncheckedIndexedAccess`, no DOM `localStorage`), and loosening the whole codebase for one third-party
file is the wrong trade. `mock-auth.spec.ts` fails if anything below the header diverges from the original.
Its exported types (`User`, function signatures) are still type-checked at every call site.

Known gaps, all handled one layer up in `../mock-token-verifier.ts`:

| Gap in the mock                                     | Mitigation                                                      |
| --------------------------------------------------- | --------------------------------------------------------------- |
| `verifyToken` never checks the signature            | Documented; production uses JWKS verification (ADR-0007)        |
| `verifyToken` never checks `exp`                    | `MockTokenVerifier` enforces it _before_ the slow call          |
| `exp` is in **milliseconds** (JWT `exp` is seconds) | Read as ms, documented                                          |
| Random 100–500 ms delay per verify                  | `CachingTokenVerifier` (hash → user until `exp`, single-flight) |
| Returns `any`                                       | Result is validated with zod before entering the domain         |
