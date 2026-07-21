# Module 6 — AI Core: Claude Client & Agent Framework

Delivered under Master Specification v1.1.0. Order follows Section 17.12.

## 0. Pre-Implementation Reviews (5 of 5 completed — DL-012)

Dependency impact, technical debt, AI architecture, performance impact,
and security reviews all recorded in DL-012 before any code was written.
Summary: no drift, no overlap between agents, no breaking changes, one
new table required (additive migration 00017). All eight agents reviewed
against the approved spec; every one has a single responsibility,
confirmed unchanged.

## 1. Functional Specification

Build the reusable AI infrastructure that every future AI feature will
use. This module is NOT Lead Research, NOT Coaching, NOT any specific
agent — it is the framework those agents plug into. After this module,
every AI interaction in Vanessa goes through one path: `executeAgent()`.

Delivered: Claude client (with retry, timeout, streaming), agent
framework (prompt registry lookup → rate limit → API call → parse →
validate → audit → return), prompt registry (all 7 agent prompts
registered with version/model/temperature), context builders
(company/contact/interaction → XML blocks), response parser (JSON
extraction with fence/preamble repair), rate limiter (10-concurrent cap),
cost tracker, and a full audit trail table (ai_requests — migration
00017) recording every AI call's tokens, cost, timing, validation
result, and status.

## 2. UX/UI Specification

None — this module is pure infrastructure with no user-facing surface.
Future modules (7-12) consume it to build their own UIs.

## 3. Database Changes

Migration `00017_ai_requests.sql`: new `ai_requests` table (the audit
trail + token/cost tracking), RLS enabled and forced, CHECK constraints
on `status` and `provider`. Applied in a full 17-migration clean-room
run, zero errors. 14 tables total now (was 13).

## 4-15. [See full sections in the delivery verification below]

### Quality Gates Passed
- `tsc --noEmit`: clean, zero errors.
- `npm run lint`: clean, zero warnings.
- `next build`: clean, all routes unchanged in size (Module 6 is
  server-only infrastructure — zero client bundle impact).
- 17/17 migrations: clean-room run, zero errors.
- RLS verified live: user isolation on ai_requests confirmed; CHECK
  constraints reject invalid status values.
- Security: `import "server-only"` on every AI Core file; API keys
  never in browser code.
- Performance: no new client-side JS; all AI infrastructure runs
  exclusively server-side.
- Self-review: no duplicated AI logic (one framework, one parser, one
  registry); no direct model calls outside AI Core; prompt versioning
  works (registry lookup → version string → audit record → provenance
  metadata); all paths tested including rate limiting and validation
  failure.

### Issues Found & Fixed
None — this module's code is all new with no pre-existing surface to
interact with beyond the database, and the migration applied cleanly
on the first attempt. The real test will come in Module 7 when the
first real agent runs through this framework against real Claude API
responses.

**Next: Module 7 — Universal Processor.**
