# ADR-0002: zod 4 as the single source of truth for validation, types and OpenAPI

- **Status:** Accepted
- **Date:** 2026-12-03

## Context

Every boundary input (`unknown`) must be validated, typed, and documented, and those three must never drift.

## Options

| Option                                     | Pros                                                    | Cons                                                                                                                        |
| ------------------------------------------ | ------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| class-validator + @nestjs/swagger          | Nest-idiomatic                                          | Types, validation and docs expressed three ways (class, decorators, `@ApiProperty`); weak at transforms; runtime reflection |
| TypeBox                                    | JSON Schema native, fast (Ajv)                          | Less ergonomic transforms; smaller Nest ecosystem                                                                           |
| nestjs-zod                                 | Zod + Nest integration                                  | Supports Nest ≤ 11 only (peer range); blocks the NestJS 12 upgrade                                                          |
| **zod 4 + own 20-line pipe + zod-openapi** | One schema → runtime check, `z.infer` type, OpenAPI 3.1 | Spec paths are declared in `openapi.document.ts`, separately from controller routes                                         |

## Decision

zod 4. `ZodValidationPipe` (common/validation) turns failures into a domain `ValidationError` (→ 400 problem).
`zod-openapi` generates the OpenAPI 3.1 document from the same schemas; Scalar renders it at `/docs`.
Config is validated with zod at boot, too.

## Consequences

- Route paths are declared twice (controller decorator and OpenAPI document). Mitigated by contract tests
  (`/openapi.json` asserted in integration tests; planned: validate every response against the document).
- Unknown query parameters are **rejected** (`.strict()`): `?query=city` silently returning everything is a
  bug that is invisible from the client side.
