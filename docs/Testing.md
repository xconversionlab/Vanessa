# Testing.md

Vanessa's testing strategy has two deliberate layers (DL-030):

1. **Vitest unit tests for the deterministic layer** — pure functions
   with no I/O. Run with `npm test` (`vitest.config.ts` at the repo
   root, `src/**/*.test.ts`).
2. **Live-database verification for the I/O layer** — Server Actions,
   RPCs, RLS, and migrations are verified against a real Postgres
   clean-room build (all 22 migrations, real `auth.uid()` stub, real
   seeded data, real cross-tenant checks), not a mocked Supabase
   client. A mock that returns whatever the test tells it to cannot
   catch the class of bug this project actually hit (the
   `count`/`data` destructuring bug, DL-029 — type-checked clean,
   silently wrong at runtime); the live pattern caught it.

## Unit Test Suite (v1.1 — 51 tests, 7 files)

| File | Covers |
|---|---|
| `src/lib/lead-intelligence/scoring.test.ts` | Lead Score 60/40 weighting, null-input defaults, label thresholds, urgency caps, priority combination, hiring-signal regex; explicit regression test for the count-bug class |
| `src/lib/memory/insights.test.ts` | Relationship Memory aggregation: staleness math, engagement ranking, objection dedupe-within-call and the ≥2-occurrence bar, response-time averaging, no fabricated values for missing history |
| `src/lib/coaching/patterns.test.ts` | "Never invent patterns": MIN_SAMPLE_SIZE floor, 60% frequency threshold, 10-call evidence window, evidence counts in every claim |
| `src/lib/coaching/trends.test.ts` | Coaching trend/direction math |
| `src/lib/ai/schemas/schemas.test.ts` | AI output validation as the DB barrier: array defaults, negative-stat rejection, required-field rejection, 9-dimension completeness |
| `src/lib/email/variables.test.ts` | Template extraction/validation/substitution incl. "visibly wrong beats silently blank" for sent emails |
| `src/lib/ai/claude.test.ts` | Gemini transport wire contract (DL-031): stubs global `fetch` to assert endpoint/request shape, system prompt isolated in `systemInstruction`, `generationConfig` mapping, token-field mapping, safety-block handling, retry vs non-retry classification, SSE streaming |

**What is deliberately not unit-tested**: Server Actions and SQL
(including `universal_search()`) — covered by the live-database layer
below. Prompt builders are exercised transitively through schema tests
plus live AI-free structural checks; asserting on prompt prose would
be a change-detector test, not a behavior test.

## Integration Testing

**Scope**: Server Actions against a real (not mocked) Postgres instance,
AI agent integration tests using recorded API responses (fixtures, not
live API calls, to keep tests deterministic and free), the Module 5
import pipeline against sample CSV/Excel files.

**Status**: Modules 1–2's Server Actions (auth) and schema were
integration-tested manually against a real local Postgres instance
during delivery (see `docs/module-1-delivery.md`, `docs/module-2-
delivery.md`) — real, not simulated, but not yet automated into a
repeatable suite a CI pipeline could run unattended.

## Database Testing

This is the one category with a concrete, repeatable procedure already
proven twice (Modules 2 and 3):

1. Provision a Postgres 16 instance with `pgcrypto`, `pg_trgm`, `vector`
   available (locally: `apt-get install postgresql postgresql-contrib
   postgresql-16-pgvector`; in CI: a Postgres service container with the
   same extensions, or a linked Supabase project).
2. Stub `auth.users` + `auth.uid()` (a session-variable-backed SQL
   function) if testing against a bare Postgres instance rather than a
   real Supabase project — real Supabase provides `auth.uid()` via its
   JWT-parsing GUC, so this stub is test-only scaffolding.
3. Apply every migration in `supabase/migrations/` in order,
   `ON_ERROR_STOP=1`, and confirm zero errors on a clean-room run.
4. FK-index-coverage check:
   ```sql
   SELECT tc.table_schema, tc.table_name, kcu.column_name
   FROM information_schema.table_constraints tc
   JOIN information_schema.key_column_usage kcu
     ON tc.constraint_name = kcu.constraint_name
    AND tc.table_schema = kcu.table_schema
   WHERE tc.constraint_type = 'FOREIGN KEY'
     AND tc.table_schema IN ('public','embeddings')
     AND NOT EXISTS (
       SELECT 1 FROM pg_indexes pi
       WHERE pi.schemaname = tc.table_schema
         AND pi.tablename = tc.table_name
         AND pi.indexdef LIKE '%(' || kcu.column_name || ')%'
   );
   ```
   Zero rows expected. This exact check caught the
   `embeddings.companies.user_id` gap in Module 2 — run it after every
   schema-changing migration, not just once.
5. RLS proof, using a non-superuser role granted table privileges
   (mirroring Supabase's `authenticated` role — a superuser bypasses RLS
   regardless of `FORCE`, so testing as one proves nothing):
   - Insert rows as two distinct fake users.
   - Confirm each session's `SELECT` returns only its own rows.
   - Confirm an unauthenticated session (`auth.uid()` unset) returns
     zero rows.
   - Attempt a cross-user `INSERT`/`UPDATE` claiming another user's
     `user_id`; confirm it's rejected by `WITH CHECK`.
6. Constraint proof: for every CHECK constraint added beyond a straight
   column type (DL-004's value lists, DL-002's `ai_confidence_meta`
   shape guard), insert one valid and one invalid row and confirm the
   database accepts/rejects correctly.
7. Cascade/relationship-memory proof: for every `ON DELETE SET NULL` FK
   (the ones documented in `docs/Database.md` as "memory that outlives
   its parent"), delete the parent and confirm the child row survives
   with the FK nulled, not deleted.

## AI Testing

Not yet applicable — no agent code exists before Module 6. Specified now
per Master Spec Section 11.4:

- Maintain a corpus of ~20 sample QUO transcripts with hand-written
  expected extractions (pain points, action items, sentiment).
- Run every agent against the corpus after any prompt version bump;
  score entity-extraction accuracy, action-item completeness, and
  coaching-score consistency against the previous prompt version's
  baseline.
- A prompt version bump that regresses corpus accuracy is not shipped —
  this is the concrete gate behind Master Spec Section 11.4's "run
  monthly" cadence, tightened to "run on every prompt change."

## Security Testing

Executed manually, live, for every module so far — not yet automated:

- RLS isolation and cross-user write rejection (see Database Testing
  above — this is simultaneously a database-integrity and a
  security test).
- `server-only` import guard on `admin.ts` and any future secret-holding
  file — confirmed by attempting (and expecting a build failure from) an
  import into a Client Component during code review, not yet a CI check.
- Zod validation on every Server Action input — confirmed by code
  inspection per module; a missing validator on a new action is a
  self-review finding, not yet a lint rule.

**Planned automation** (not yet built): an ESLint rule or a small script
asserting every file in `src/actions/*.ts` both imports a Zod schema and
calls `.safeParse`/`.parse` before any `supabase.from()` call — would
convert this from a manual review item into an enforced gate.

## Performance Testing

- Bundle size checked via `next build`'s route-by-route First Load JS
  output after every module (Modules 1–2: all routes <115 KB, zero
  regression between them).
- Index coverage checked via the FK query above, plus a manual
  `EXPLAIN ANALYZE` pass on `universal_search()` and any new
  list/filter query once Module 3+ introduces real query patterns
  against non-trivial data volumes.
- No load/stress testing yet — appropriate for Phase 1's single-user
  scale; revisit before Phase 3 multi-tenancy, when concurrent-user
  load becomes a real variable instead of a theoretical one.
- Module 9 (Coaching): live-tested at 50 coached calls (450 individual
  dimension scores) — pagination, dimension+score filtering, and full-
  history aggregation (the basis for trend/pattern computation) all
  completed in single-digit milliseconds. Existing indexes
  (`idx_coaching_scores_user`, `idx_coaching_summaries_user`,
  `idx_interactions_occurred`) proved sufficient; no new indexes needed.
- Module 12 (Universal Search): live-tested the extended
  `universal_search()` RPC across all 8 result types against realistic
  seeded data, including a genuinely correct full-text non-match
  (AND-semantics) and RLS isolation confirmed even when explicitly
  passing another user's ID as an RPC parameter.

## Regression Testing

- Every module's delivery re-runs `tsc --noEmit` and `next build`
  against the **full accumulated codebase**, not just the new module's
  files — this is how Module 2 caught (and confirmed the absence of) any
  breakage in Module 1's auth flow when `database.ts` was regenerated.
- Bundle-size table (Section "Performance Testing" above) is compared
  module-over-module specifically to catch silent regressions, not just
  checked in isolation.
- No automated regression suite (Playwright) yet — see Acceptance
  Testing below for the plan.

## Acceptance Testing

**Framework**: Playwright (Master Spec Section 11.3), introduced once
there's a real user-facing flow worth scripting end-to-end — Module 3's
company create → view → edit → deactivate flow is the first candidate.

**Planned initial suite** (not yet implemented):
- Login flow (Module 1).
- Create company → view profile → edit → deactivate (Module 3).
- Create contact → link to company → view on company profile (Module 4).
- Import a lead list → confirm companies created (Module 5).
- Universal Processor: paste → process → review → approve (Module 7).
- Universal Search: type a query → click a result → land on the right
  detail page (delivered Module 12 — originally planned as Module 11,
  see `vanessa-master-spec.md` Section 12's reconciliation). Command
  palette (Cmd/Ctrl+K): quick action → navigate; search query → debounce
  → grouped results.
- Coaching: process a call → view scorecard → set a goal → filter
  history by dimension (Module 9).

Each is added to the suite in the module that delivers the flow it
tests — not batched into a single later "add tests" module, so the
suite's coverage always matches what's actually shippable at any given
point.
