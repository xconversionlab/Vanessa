# Development-Guide.md

## Coding Standards

- Strict TypeScript everywhere (`tsconfig.json`: `strict: true`,
  `noUncheckedIndexedAccess: true`). No `any` without a `// SAFETY:`
  comment explaining why it's unavoidable.
- No TODO comments, no stub implementations, no placeholder functions —
  a module isn't delivered until every path it touches actually works.
  Incomplete work stays out of the module entirely; it doesn't ship
  half-stubbed (Section 17.4).
- No dead code, no duplicated logic, no unused imports — enforced by
  ESLint + `tsc --noEmit` as a delivery gate, not a style suggestion.
- Prefer composition over duplication: shared logic goes in `src/lib`,
  shared UI in `src/components/shared`, before a second copy of similar
  logic is written anywhere.
- Prefer simplicity over speculative abstraction: no factory/strategy/
  plugin layering for needs Phase 1 doesn't have yet. Add an abstraction
  when a second concrete case exists, not in anticipation of one.

## Folder Structure

Canonical layout is Master Spec Section 4. Quick reference:

```
src/app/            Route segments — (auth) and (app) groups, api/
src/lib/supabase/    3 client contexts: client.ts (browser), server.ts
                     (RSC/Server Actions), admin.ts (service-role, rare)
src/lib/ai/          Claude/Grok clients + prompt templates (Module 6+)
src/lib/validators/  Zod schemas, one file per domain
src/lib/utils/       cn.ts, errors.ts (ActionResult), dates.ts, format.ts
src/actions/         Server Actions, one file per domain — the real API
src/components/ui/   Shared primitives (Button, Input, Label, ...)
src/components/<domain>/   Domain-specific components
src/types/           database.ts (generated) + domain interfaces
supabase/migrations/ Numbered, additive-only SQL migrations
docs/                This documentation set
```

A fact/component/action belongs in exactly one domain folder — never
duplicated across `companies/` and `contacts/` because a company profile
happens to show contact info; import the contact component instead.

## Naming Conventions

- Files: kebab-case (`company-card.tsx`, `search-bar.tsx`).
- Components: PascalCase matching the filename's meaning
  (`company-card.tsx` exports `CompanyCard`).
- Server Actions: camelCase, verb-first, domain-suffixed where it
  disambiguates (`getCompanies`, `createCompany`, `researchCompany`).
- Zod schemas: camelCase, `<domain><Verb>Schema`
  (`companyCreateSchema`, `companyUpdateSchema`).
- Types/interfaces: PascalCase, matching the domain noun (`Company`,
  `CompanyCreateInput`, `CompanyWithRelations`).
- Database: snake_case throughout (Postgres convention), mapped to
  camelCase only at the TypeScript boundary if a future module chooses
  to (Module 3 keeps snake_case end-to-end for now, matching
  `database.ts`'s generated shape directly — no mapping layer, one less
  thing to keep in sync).
- Migration files: `NNNNN_description.sql`, zero-padded to 5 digits,
  strictly increasing, never reused (Section 17.8).

## Server Action Rules

1. `"use server"` at the top of the file (not per-function, to keep a
   domain's actions in one file per Section 4).
2. First statement: Zod-parse the input. Return
   `fail(message, "VALIDATION_ERROR")` immediately on failure — no
   partial processing of unvalidated input.
3. Second: `const supabase = await createClient()` — never use
   `admin.ts` unless the action is a cron/webhook handler with no user
   session to work from (Section 17.9's documented exception list).
4. Every query/mutation relies on RLS for ownership enforcement — don't
   add a redundant `.eq('user_id', ...)` *instead of* RLS, but adding it
   *in addition* (defense in depth) is fine and often clarifies intent.
5. Return `ok(data)` or `fail(message, code)` — never throw an
   unhandled exception across the Server Action boundary; wrap
   Supabase/AI calls in try/catch and translate failures into the
   `ActionResult` shape.
6. AI-touching actions (Module 6+) additionally: build the prompt from a
   dedicated `src/lib/ai/prompts/*.ts` function (never inline the prompt
   string in the action), validate the parsed response with Zod before
   any database write, and write `ai_confidence_meta` alongside the
   result.

## Component Rules

- Server Component by default. `"use client"` only when the component
  needs `useState`/`useEffect`/`useTransition`, browser APIs, or event
  handlers that can't be expressed as a Server Action form `action=`.
- Data fetching happens in Server Components via `createClient()`
  directly — never fetch from a Client Component via a `useEffect` +
  Server Action combo when a Server Component render would do it in one
  fewer round trip.
- Shared primitives (`src/components/ui/*`) take `className` via `cn()`
  merging (`tailwind-merge`) and forward refs, matching the pattern
  established in Module 1's `Button`/`Input`.
- One primary action per screen (Section 17.11) — a list page's primary
  action is "create new," a detail page's is the domain-appropriate next
  step (e.g. company profile → "Process a Call" or "Research").

## TypeScript Rules

- `Database` type (`src/types/database.ts`) is the single source of
  truth for table shapes — domain interfaces (`Company`, `Contact`, ...)
  in `src/types/*.ts` are hand-authored supersets/views for
  ergonomics (matching Master Spec Section 5), but every field must
  trace back to a real `database.ts` column; a domain interface never
  invents a field the schema doesn't have.
- `ActionResult<T>` is the only return shape for Server Actions — no
  action returns a bare value or throws past its own boundary.
- Enums from Postgres (`company_type`, `lead_stage`, etc.) are consumed
  as their generated union-of-string-literals type
  (`Database["public"]["Enums"]["lead_stage"]`), re-exported under a
  friendlier name in the domain type file (`export type LeadStage =
  Database["public"]["Enums"]["lead_stage"]`) rather than redefined by
  hand — one definition, not two that can drift.

## Migration Workflow

1. Write `supabase/migrations/000NN_description.sql`, continuing the
   sequence — check `docs/Database.md`'s migration table for the next
   number.
2. Apply locally (`supabase db push` against a local/linked dev project,
   or the sandboxed verification approach used during Modules 2–3 when
   no live project is connected) and confirm zero errors.
3. Run the FK-index-coverage check and the RLS live-query proof pattern
   from `docs/Testing.md` → Database Testing before considering the
   migration done.
4. Regenerate `src/types/database.ts` — see "Regenerating Database
   Types" below for the exact procedure. This step is not optional and
   not deferrable to a later commit: a migration and its type
   regeneration land in the same delivery, same as `Database.md`'s
   update in step 5.
5. Update `docs/Database.md`'s table/index/policy/migration lists in the
   same delivery — never as a follow-up (Engineering Rules, this
   document's governing instruction).
6. If the migration deviates from what `vanessa-master-spec.md` Section 3
   literally says, record why in `docs/decision-log.md` before writing
   the SQL, not after.

## Regenerating Database Types (DL-018)

`src/types/database.ts` is generated, never hand-edited. Every migration
that changes the schema invalidates it — a stale `database.ts` compiles
clean (TypeScript has no way to know the live schema disagrees) but lets
wrong types through silently, exactly the "type-level lie" this
procedure exists to prevent (DL-018 found a real instance of this: three
`real`-typed columns had been mistyped as `unknown` for two modules'
worth of migrations before the fix).

**Preferred method — when Docker access to a real Supabase project is
available:**
```bash
supabase gen types typescript --linked > src/types/database.ts
```

**Fallback method — this project's actual build environment (no Docker/
postgres-meta container available), and any environment without a
linked Supabase project:**
```bash
# Apply every migration to a real Postgres instance first, then:
python3 scripts/generate-database-types.py
# or:
npm run types:generate
```
`scripts/generate-database-types.py` introspects
`information_schema`/`pg_enum`/`pg_proc` directly against whatever
Postgres connection `psql`'s normal environment variables
(`PGHOST`/`PGUSER`/`PGPASSWORD`/`PGDATABASE`) point to, or pass
`--db-url postgresql://...` explicitly. Full rationale for why this
fallback exists and what it does/doesn't automate is in the script's
own module docstring — read it before modifying the script, not just
before running it.

**Before committing any migration, verify no drift** (catches the case
where someone regenerated types against a database that doesn't
actually have the new migration applied, or forgot to regenerate at
all):
```bash
npm run types:check-drift
```
This is the automated verification script the CTO audit (DL-018)
recommended — it exits non-zero if `src/types/database.ts` doesn't
exactly match what the live schema would generate right now, or if a
new RPC function exists in the database that
`generate-database-types.py`'s `KNOWN_FUNCTIONS` registry doesn't know
about yet (a function's TypeScript return shape can't be fully
auto-inferred from Postgres's catalogs without significant extra work,
so new RPC functions need one manual signature added to that script —
the drift check turns "forgot to do this" into a build-time failure
instead of a silent gap).

`RELEASE-CHECKLIST.md`'s migration verification step includes running
this check before any release that touched `supabase/migrations/`.

## Quality Gates (restated from Master Spec Section 17.7 — binding on every module)

1. Production build succeeds, zero errors.
2. `tsc --noEmit` passes, zero errors.
3. ESLint passes, zero warnings on new code.
4. Responsive at 360px / 768px / 1024px / 1440px.
5. Chromebook compatibility: no hover-only primary actions, touch and
   trackpad both work.
6. Database integrity: RLS on every new table, FK indexes present.
7. API/Action consistency: `ActionResult<T>` shape, `ErrorCode` union.
8. Security review passed (`docs/Testing.md` → Security Testing).
9. Performance review passed (`docs/Testing.md` → Performance Testing).
10. No duplicated logic, no unused code, no dead imports.
11. AI-dependent screens degrade gracefully when the AI call fails.
12. Documentation (this file's sibling docs) updated in the same
    delivery — added by this instruction's Engineering Rules, checked
    explicitly in `RELEASE-CHECKLIST.md`.

## AI Core Rules (Module 6 onward)

Every AI interaction in Vanessa goes through `executeAgent()` from
`@/lib/ai`. Future modules must NEVER:
- Import `@google/genai` directly (or any model-provider SDK).
  `src/lib/ai/claude.ts` is the single transport boundary.
- Call `fetch()` to the Claude/Grok API directly.
- Parse AI JSON responses themselves (use the framework's `extractJson`).
- Skip Zod validation of AI output before any database write.
- Write to `ai_*` columns without also writing `ai_confidence_meta`.

Instead, they:
1. Register a prompt in `src/lib/ai/prompt-registry.ts` (with a
   versioned ID following `<agent>@<semver>`).
2. Write a prompt template function in `src/lib/ai/prompts/<agent>.ts`.
3. Define a Zod schema for the expected output shape.
4. Call `executeAgent({ promptId, systemPrompt, userMessage, outputSchema, userId })`.
5. Receive a fully validated `AIResult<T>` with the audit trail already
   written.

The rate limiter, retry logic, timeout, JSON parsing, cost tracking,
and audit trail are all handled by the framework — agents don't
implement any of these themselves.

## `server-only` Guard Policy (DL-018)

`import "server-only"` belongs on a module when BOTH are true: (1) it
would be unsafe or nonsensical to run in a browser bundle (touches
secrets, database credentials, or server-side-only Node APIs), AND
(2) nothing legitimately needs to import it from a Client Component,
now or foreseeably.

**Does have the guard**: the Claude/Resend SDK wrapper files, the AI
Core's orchestration/parsing/rate-limiting files, `src/lib/supabase/
server.ts` (the SSR server client) and `middleware.ts` (confirmed safe
in the Edge runtime by an empirical build test, not assumed), AI prompt
builders, `extract-hints.ts`, the HTML sanitizer (`sanitize.ts` —
distinct from `sanitize-client.ts`'s client-safe preview approximation,
see that file's own comment for why two exist).

**Does NOT have the guard, deliberately**:
- `src/lib/supabase/client.ts` — the browser Supabase client. It has
  its own `"use client"` directive; adding `server-only` would
  contradict that directly. (Currently unused — reserved for a future
  Client Component needing live/interactive Supabase access, e.g.
  realtime subscriptions — but its client-safety is a design property,
  not a function of current usage.)
- `src/lib/validators/*.ts` (Zod schemas) and `src/lib/ai/schemas/*.ts`
  (AI output Zod schemas) — these are pure, framework-agnostic
  validation contracts, not server implementation. At least one
  (`ai/schemas/email-composer.ts`) is already imported for a real
  runtime value (`EMAIL_TYPES`) by a Client Component
  (`email-composer.tsx`), confirming they're genuinely shared-type-like
  rather than server-only in nature — consistent with how a Zod schema
  is commonly reused for both client-side pre-validation and
  server-side enforcement.

When adding a new file to `src/lib/`, ask which category it falls into
before deciding — don't default to adding the guard everywhere "to be
safe," since that forecloses legitimate client reuse of validation
logic, and don't default to omitting it everywhere either, since that's
how two dead imports and a naming collision shipped undetected in an
earlier module (see `docs/decision-log.md` DL-016/DL-017).
