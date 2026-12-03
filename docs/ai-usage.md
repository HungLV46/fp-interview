# AI usage

The project scaffold (structure, tooling, cross-cutting infrastructure, docs skeleton) was produced with an
AI pair programmer (Claude Code), driven by the acceptance checklist and reviewed decision by decision.
Every file was read, run and verified: lint, typecheck, unit + integration tests and a Docker Compose smoke test.
The core search query is intentionally left as the next, separately reviewed step (ADR-0003).

## Agent instructions in the repository

Rules that an AI agent cannot infer from the code are written down, so any agent (or new teammate) gets them right:

- [`AGENTS.md`](../AGENTS.md): how to verify a change, architecture and HTTP rules, migration policy, files that must
  not change, and versions that must stay in sync. Tool-neutral; [`CLAUDE.md`](../CLAUDE.md) imports it for Claude Code.
- [`.claude/settings.json`](../.claude/settings.json): allows the read-only and checking commands (lint, typecheck,
  tests), asks before `db:reset` and dependency changes, blocks reading `.env` and editing the vendored mock and the
  challenge brief, and formats every edited file with Prettier through a `PostToolUse` hook.

These are guardrails, not a replacement for review: CI runs the same checks on every push.
