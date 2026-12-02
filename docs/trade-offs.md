# Trade-offs and deliberate shortcuts

| Decision                                             | Why                                                                  | What changes in production                              |
| ---------------------------------------------------- | -------------------------------------------------------------------- | ------------------------------------------------------- |
| Postgres from day one instead of an in-memory index  | The scaling path _is_ the hard part; avoid a rewrite later           | Read replicas / OpenSearch behind the same port         |
| Prefix match only, no ranking or substring           | Index-served and predictable; see ADR-0007                           | Trigram or OpenSearch behind the same port              |
| Mock auth with exp check + cache                     | Contract given by the challenge                                      | —                                                       |
| Token cache delays revocation ≤ 5 min                | Removes 100–500 ms from every request                                | Shorter TTL or revocation list if writes appear         |
| In-memory rate-limit counters                        | Single replica is correct; zero infra                                | Redis storage                                           |
| No `total` in search responses                       | `count(*)` costs as much as the search                               | Estimated or capped counts if product needs them        |
| Unsigned cursors                                     | Tampering grants nothing; payload validated + bound to query         | Sign if cursors ever carry authorization-relevant state |
| Unknown query params rejected                        | Catches client bugs early                                            | Revisit if many third-party clients need lenience       |
| `/metrics` on the public port                        | Simplicity locally                                                   | Internal port or ingress block                          |
| Vendored mock with `@ts-nocheck` header              | Don't loosen strictness repo-wide for one 3rd-party file             | —                                                       |
| Route paths declared twice (controller + OpenAPI)    | Keep zod as the single schema source without Nest decorator coupling | Contract test validates responses against the spec      |
| NestJS DI instead of a hand-written `buildApp(deps)` | Framework-provided composition, test overrides                       | —                                                       |
| Node 22 (maintenance LTS) rather than 24             | Matches the dev machine; EOL April 2027                              | Upgrade to Node 24 LTS                                  |
