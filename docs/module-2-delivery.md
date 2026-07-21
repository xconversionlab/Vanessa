# Module 2 — Database Schema & Migrations

Delivered under Master Specification v1.1.0. Order follows Section 17.12.

## 0. Dependency Impact Assessment (pre-implementation, per this module's brief)

**Impact on Module 1:**
- `src/types/database.ts` — Module 1 shipped an honest empty placeholder
  (`Tables: Record<string, never>`). This module replaces its contents
  entirely with the real schema's types. This is an **interface change**,
  not a breaking one: every Module 1 file that imports `Database` (the
  three Supabase clients) does so generically (`createBrowserClient<Database>`,
  etc.) without referencing any specific table — so widening the type from
  empty to populated adds type information without invalidating any
  existing call site. Verified by running `tsc --noEmit` against the full
  Module 1 codebase after the swap (Section 15 below): zero errors.
- No other Module 1 file references `Database` table shapes yet (Module 1
  has no data access beyond `auth.users`, which Supabase types separately
  via its own SDK, not through our `Database` interface).

**Required migrations:** None retroactively — this module *is* the
migration set. No Module 1 artifact required a migration.

**Required interface changes:** Only `database.ts`, as above.

**Backward compatibility verdict:** Maintained. Module 1's auth flows,
app shell, and Server Actions are unmodified and re-verified working
(build + typecheck) against the new types. Proceeding.

## 1. Functional Specification

Deliver the complete Phase 1 database schema from Master Spec Section 3,
as a sequence of applied, numbered, additive migrations (Section 17.8),
plus the AI provenance columns added by the Section 17.3 addendum
(implementing Decision Log DL-002). After this module: every table Phase 1
needs exists, is indexed, is full-text searchable, is RLS-protected, and
has been exercised against a real Postgres instance with real data — not
just reviewed as SQL text.

## 2. UX/UI Specification

None — this module has no UI surface. (Section 12 confirms Module 2 is
schema-only; UI consuming this schema begins in Module 3.)

## 3. Database Changes

15 migrations, `supabase/migrations/00001` through `00015`:

| # | File | Contents |
|---|------|----------|
| 1 | `00001_extensions.sql` | pgcrypto, pg_trgm, vector |
| 2 | `00002_enums.sql` | 7 enums (Section 3.1, verbatim) |
| 3 | `00003_companies.sql` | `companies` + shared `update_updated_at()` trigger fn |
| 4 | `00004_contacts.sql` | `contacts` + `contact_companies` junction |
| 5 | `00005_interactions.sql` | `interactions` (the relationship timeline) |
| 6 | `00006_action_items.sql` | `action_items` |
| 7 | `00007_emails.sql` | `emails` |
| 8 | `00008_coaching.sql` | `coaching_scores` + `coaching_summaries` |
| 9 | `00009_patterns.sql` | `patterns` (Phase 2 consumer, Phase 1 schema) |
| 10 | `00010_daily_briefs.sql` | `daily_briefs` |
| 11 | `00011_lead_imports.sql` | `lead_imports` |
| 12 | `00012_embeddings.sql` | `embeddings.interactions`, `embeddings.companies` |
| 13 | `00013_search_functions.sql` | `search_interactions()`, `universal_search()` |
| 14 | `00014_rls_policies.sql` | RLS on all 13 tables (DL-005 hardened) |
| 15 | `00015_ai_provenance.sql` | `ai_confidence_meta` columns (DL-002) |

Three deviations from Section 3's literal SQL, each recorded in the
Decision Log rather than silently changed:

- **DL-004**: `direction`, `action_type`, `variant`, `pattern_type`,
  `status` (on `lead_imports`) get CHECK constraints enforcing the value
  lists Section 3's own prose already documents.
- **DL-005**: RLS policies get explicit `WITH CHECK` and every table gets
  `FORCE ROW LEVEL SECURITY`.
- A quality-gate fix (not a design decision, logged here for
  completeness): `embeddings.companies` was missing the `idx_emb_*_user`
  index that `embeddings.interactions` has — added `idx_emb_companies_user`
  to close the asymmetry, found by the FK-index-coverage check in Section
  11 below.

## 4. API Contracts

None new. `search_interactions()` and `universal_search()` are Postgres
functions, not Server Actions — Module 11 (Universal Search) wraps
`universal_search()` in a Server Action per Section 7.1's
`searchActions.universalSearch()` contract; that wrapper doesn't exist yet
by design (out of this module's scope).

## 5. TypeScript Interfaces

`src/types/database.ts` fully regenerated from the live, migrated schema
(830 lines: 13 table Row/Insert/Update shapes across two schemas, 7 enum
unions, 2 function signatures). See Section 6 below for why this was
introspected rather than run through the standard `supabase gen types`
command, and how to get the canonical version later.

## 6. Folder Structure

```
supabase/
├── migrations/
│   ├── 00001_extensions.sql
│   ├── 00002_enums.sql
│   ├── 00003_companies.sql
│   ├── 00004_contacts.sql
│   ├── 00005_interactions.sql
│   ├── 00006_action_items.sql
│   ├── 00007_emails.sql
│   ├── 00008_coaching.sql
│   ├── 00009_patterns.sql
│   ├── 00010_daily_briefs.sql
│   ├── 00011_lead_imports.sql
│   ├── 00012_embeddings.sql
│   ├── 00013_search_functions.sql
│   ├── 00014_rls_policies.sql
│   └── 00015_ai_provenance.sql
├── seed.sql
└── config.toml

src/types/database.ts   (regenerated)
```

Matches Master Spec Section 4 exactly, plus `config.toml` — a minor,
undocumented-in-spec addition for contributors who want to run
`supabase start` locally; noted here rather than silently added.

## 7. Server Actions

None in this module (schema-only, per Section 12).

## 8. Components

None in this module.

## 9. Validation

Database-level validation via CHECK constraints (score ranges 0–100 or
1–10, enum-backed columns, the five DL-004 value-list constraints, and
the DL-002 `ai_confidence_meta` shape guard). Zod schemas at the
application layer are introduced per-domain starting Module 3, validating
before these DB constraints are ever reached — DB constraints are the
last line of defense, not the primary one (Section 8's stated pattern).

## 10. Security Review (Section 17.9 checklist)

- ✅ RLS enabled **and forced** on all 13 tables (DL-005).
- ✅ Every policy scoped to `auth.uid() = user_id`, with matching
  `WITH CHECK` — verified live: a session authenticated as user A was
  unable to `INSERT` a row claiming `user_id` = user B (query result:
  `ERROR: new row violates row-level security policy`).
- ✅ Verified live: a session authenticated as user A retrieved only user
  A's `companies` row; user B, only user B's; an unauthenticated session
  (`request.jwt.uid` unset), zero rows.
- ✅ `universal_search()` / `search_interactions()` are `SECURITY INVOKER`
  (the default) — they run under the calling role's RLS, not the
  function owner's, so passing a mismatched `search_user_id` still can't
  surface another user's rows; RLS filters the underlying tables
  regardless of the parameter.
- ✅ No secrets touched by this module (schema-only).

## 11. Performance Review (Section 17.10 checklist)

- ✅ Every foreign key has a supporting index — checked programmatically
  against `information_schema` + `pg_indexes`; caught and fixed one gap
  (`embeddings.companies.user_id`, see Section 3).
- ✅ Full-text search uses generated `tsvector` columns + GIN indexes
  (not `to_tsvector()` computed at query time) on `companies`, `contacts`,
  `interactions` — search stays fast as row counts grow.
- ✅ `pg_trgm` GIN indexes on name fields support fuzzy/partial-match
  lookups (typo-tolerant company/contact search) without a sequential scan.
- ✅ `ivfflat` vector indexes on both embedding tables — accepted the
  Postgres-emitted "low recall until populated" notice as expected/normal
  for an empty table (Postgres's own documented guidance is to build
  these once there's data; re-indexing after Module 7 starts writing
  embeddings is the correct follow-up, not a Module 2 defect).
- ✅ Composite indexes match actual query shapes from Section 7.1's
  planned Server Actions (e.g. `idx_companies_lead_stage(user_id,
  lead_stage)` matches "get my companies at stage X", not two separate
  single-column indexes requiring a bitmap AND).

## 12. Testing Strategy

Executed now, against a real Postgres 16 + pgvector instance provisioned
in the build environment (not a live Supabase project, since none is
connected yet — this is the closest available proxy and exercises
identical SQL/RLS semantics):

1. Applied all 15 migrations in sequence, clean-room, twice (once
   pre-fix, once post-fix) — zero errors on the final run.
2. Seeded two distinct `auth.users`, inserted data as each under a
   non-superuser role mimicking Supabase's `authenticated` role.
3. Verified RLS row isolation, cross-user write rejection, unauthenticated
   lockout.
4. Verified `universal_search()` returns correct, ranked results.
5. Verified the `ai_confidence_meta` shape-guard CHECK and the
   `action_type` CHECK both accept valid input and reject invalid input.
6. Verified `ON DELETE SET NULL` behavior: deleting a company leaves its
   contacts and interactions intact with the FK nulled — the schema-level
   guarantee behind "Vanessa never forgets."
7. Verified FK → index coverage programmatically.

Deferred to Module 2's future re-run once a real Supabase project exists:
the same suite against `supabase db push` output, to confirm the hosted
Postgres version/config produces identical results (expected, since
nothing here uses sandbox-specific behavior, but not yet re-proven on
the actual target platform).

## 13. Self-Review (Section 17.6)

Architecture: additive, matches Section 3 with three documented,
justified deviations (DL-004, DL-005, the index fix). Security: checklist
above, passed, proven live rather than asserted. Performance: checklist
above, passed. Scalability: `org_id` columns present on every table per
Section 2.4, ready for Phase 3 without a later migration to add them.
Maintainability: one shared `update_updated_at()` trigger function reused
by every table needing it, not duplicated per-table. UX: N/A. Accessibility:
N/A. Database: verified via live execution, not just static review — the
strongest form of this gate available. API consistency: N/A (no Server
Actions yet). Future SaaS compatibility: multi-tenant columns present;
RLS policies are Phase-1-scoped by design and documented in Section 2.4
as the exact place Phase 3 extends them.

## 14. Issues Found & Fixed

1. `universal_search()`'s `ORDER BY relevance` failed at apply time —
   Postgres cannot resolve a bare column alias across `UNION ALL` branches
   unless it's aliased in the first branch (or referenced positionally).
   Fixed by wrapping the three branches in a `WITH results AS (...)` CTE
   with the alias set once, then `SELECT * FROM results ORDER BY
   relevance`. Caught by actually running the migration, not by reading it.
2. `embeddings.companies` was missing a `user_id` index present on its
   sibling table `embeddings.interactions` — asymmetry in the original
   spec SQL. Fixed by adding `idx_emb_companies_user` before delivery.
3. Confirmed (not a defect, but verified rather than assumed): RLS's
   implicit `WITH CHECK = USING` behavior for `FOR ALL` policies. Made
   explicit anyway per DL-005 to remove reliance on that implicit
   Postgres behavior for future maintainers.

## 15. Final Delivery — Verification Output

```
$ (apply all 15 migrations to a clean database)
15/15 migrations applied cleanly, zero errors, final clean-room run

$ SELECT count(*) FROM information_schema.tables WHERE table_schema IN ('public','embeddings');
13

$ SELECT count(*) FROM pg_policies WHERE schemaname IN ('public','embeddings');
13

$ SELECT count(*) FROM pg_indexes WHERE schemaname IN ('public','embeddings');
59

$ (RLS proof — authenticated as user A)
SELECT name, user_id FROM companies;
 Acme DSP Logistics | 11111111-1111-1111-1111-111111111111   (only user A's row)

$ (RLS proof — cross-user insert attempt as user A, targeting user B's id)
INSERT INTO companies (user_id, name) VALUES ('222...', 'Injected Row');
ERROR: new row violates row-level security policy for table "companies"

$ (relationship-memory proof)
DELETE FROM companies WHERE name = 'Acme DSP Logistics';
-- interactions row survives, company_id set NULL, quo_transcript intact
-- contacts row survives, primary_company_id set NULL

$ npx tsc --noEmit   (full app, against regenerated database.ts)
✓ clean, zero errors

$ npm run build      (Module 1 app shell + auth, against new types)
✓ Compiled successfully
✓ Generating static pages (8/8)
✓ All routes unchanged in size, zero regressions
```

Module 2 is complete, verified against a live database rather than
reviewed as text, and passes every applicable Section 17.7 quality gate.
Backward compatibility with Module 1 confirmed by re-running its full
build and typecheck against the new schema types.

**Next: Module 3 — Company Management.**
