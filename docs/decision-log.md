# Vanessa — Decision Log

Permanent, append-only. See Master Specification Section 17.5 for format
and rationale. New entries are appended below DL-002; existing entries are
never edited or removed.

## DL-001 — AI writes are proposals, not direct mutations
Date: 2026-07-20
Decision: Agent 3 (Call Processing) never writes directly to companies/contacts
  fact columns. It writes proposed updates to interactions.ai_company_updates /
  ai_contact_updates. The user approves in the Universal Processor review step,
  and only then are companies/contacts rows updated.
Reason: Section 3 originally implied direct writes ("Writes to: companies
  (updates), contacts (updates)"), which would let an AI hallucination silently
  overwrite a verified fact like fleet_size. Facts vs AI (Section 3, "Never
  mix them") requires a human-in-the-loop gate before AI-derived data becomes fact.
Alternatives considered: (a) direct writes with an audit trail for rollback —
  rejected, rollback-after-the-fact is weaker than approve-before-write for a
  single-user tool where the approval step costs one click; (b) direct writes
  only for fields currently null — rejected, still allows corrupting a field
  the user corrected manually before Vanessa saw it.
Trade-offs: Adds one review step to the Universal Processor flow (Module 7)
  that the original spec's UX section (13.3) described as more automatic.
  Accepted because correctness of the memory outweighs one extra click.
Spec version at time of decision: v1.1.0

## DL-002 — Provenance metadata is uniform across all AI columns
Date: 2026-07-20
Decision: Every AI-inference column group gets a companion ai_confidence_meta
  jsonb column storing confidence, prompt_version, model_version, generated_at.
Reason: Section 6.3 required agents to reason about confidence but Section 3
  had no place to persist it structurally (ai_confidence existed only on
  companies). Coaching, research, and processing outputs needed the same
  traceability for debugging prompt regressions over time.
Alternatives considered: A separate ai_generations audit table keyed by
  (table, row_id, column_group) — rejected for Phase 1 as unnecessary
  normalization; the jsonb column is queryable enough at single-user scale
  and avoids a join on every profile page render.
Trade-offs: Slight denormalization; if Phase 3 needs cross-user prompt
  analytics, a proper ai_generations table becomes worth the migration then.
Spec version at time of decision: v1.1.0

## DL-003 — Module 1 ships a real dashboard placeholder, not a stub
Date: 2026-07-20
Decision: /dashboard renders real content (welcome message, build-order
  preview) backed by a real Server Action (getCurrentUserAction), rather
  than an empty page or a TODO-marked component.
Reason: Section 17.4 prohibits placeholder implementations. A page that
  compiles but does nothing still violates that rule if it's presented as
  "done" — the bar is that everything shipped in a module actually works,
  not that every future module's content already exists.
Alternatives considered: Skip the dashboard route entirely until Module 12
  — rejected, because middleware and the (app) layout both need a default
  authenticated landing route to redirect to, and leaving it 404ing fails
  the Module 1 "user can sign up, log in, and see an empty dashboard" exit
  criterion from the Master Specification's own Module 1 description.
Trade-offs: None — this is the minimum real implementation, not a
  shortcut.
Spec version at time of decision: v1.1.0

## DL-004 — Free-text status/type/variant fields get CHECK constraints
Date: 2026-07-20
Decision: Columns Section 3.2 documents as "one of: X, Y, Z" in prose but
  typed as plain `text` (interactions.direction, action_items.action_type,
  emails.variant, patterns.pattern_type, lead_imports.status) now carry an
  explicit CHECK constraint enforcing that same documented value list at
  the database level.
Reason: A plain `text` column with an intended-but-unenforced value set is
  a data integrity gap — a typo in a Server Action or a future n8n
  workflow could silently write an action_type the UI's filters don't
  recognize, and nothing in the schema would catch it. Section 3's own
  prose already specifies the allowed values; enforcing them is applying
  the spec's stated intent, not adding new scope.
Alternatives considered: Convert these to proper Postgres ENUMs, matching
  the pattern already used for company_type/lead_stage/channel/etc. —
  rejected for these five specifically because Section 3.2 lists them as
  plain `text` deliberately in places where Phase 2/3 may need to add
  values without a migration-time ENUM alteration (e.g. new action types
  as automation workflows grow); a CHECK constraint is one migration to
  loosen later, whereas an ENUM requires ALTER TYPE ... ADD VALUE with its
  own transactional caveats.
Trade-offs: A new allowed value (e.g. a new email variant) requires a
  migration to widen the CHECK, same cost as it would for a genuinely
  free-text column with app-level-only validation — but the DB now catches
  what the app validation might miss.
Spec version at time of decision: v1.1.0

## DL-005 — RLS hardened with explicit WITH CHECK and FORCE ROW LEVEL SECURITY
Date: 2026-07-20
Decision: Every RLS policy in migration 00014 now specifies WITH CHECK
  (auth.uid() = user_id) in addition to USING (auth.uid() = user_id), and
  every table has FORCE ROW LEVEL SECURITY set, not just ENABLE ROW LEVEL
  SECURITY.
Reason: Section 3.2's original policies only specified USING. Postgres
  applies USING as the WITH CHECK for FOR ALL policies when none is given,
  so behavior is equivalent today — but leaving it implicit means a future
  edit that changes USING without noticing the missing WITH CHECK could
  silently reopen a write-side hole. Making it explicit is defense against
  that maintenance mistake, not a behavior change today. FORCE ROW LEVEL
  SECURITY additionally protects against the table owner role (which
  normally bypasses RLS) ever being used by a misconfigured Edge Function
  or migration script instead of the intended `authenticated` role.
Alternatives considered: Leave USING-only, relying on Postgres's documented
  implicit behavior — rejected because Section 17.9's security review is
  supposed to catch exactly this class of "technically correct today,
  fragile under future edits" issue.
Trade-offs: None functionally. Slightly more verbose migration file.
Spec version at time of decision: v1.1.0

## DL-006 — deleteCompany() is a soft delete (is_active = false)
Date: 2026-07-20
Decision: Module 3's deleteCompany() action sets companies.is_active =
  false rather than deleting the row. getCompanies() filters to
  is_active = true by default; callers can pass isActive: false to see
  deactivated companies.
Reason: Section 17.8 cautions against destructive operations on tables
  that hold user data. A hard delete of a company would (correctly, via
  ON DELETE SET NULL) preserve its interactions/contacts/action_items —
  but would destroy the company's own researched facts (DOT number,
  fleet size, AI research data, notes on why the deal died), which are
  exactly the kind of information worth keeping for "why did we stop
  pursuing this account" review later. A soft delete keeps that
  available without cluttering the default list view.
Alternatives considered: Hard delete with ON DELETE SET NULL on
  dependent tables (as the schema already supports) — rejected for the
  reason above; the schema's SET NULL behavior remains available and
  correct if a genuinely permanent delete is ever added as an explicit,
  separately-confirmed action later, but is not what "remove this
  company from my list" should do by default.
Trade-offs: Deactivated companies still count against nothing visible in
  Phase 1 (no storage/row-count limits at this scale) — acceptable.
  Requires every list query to filter on is_active, which getCompanies()
  now does by default so this can't be forgotten by a future caller.
Spec version at time of decision: v1.1.0

## DL-007 — Upgraded @supabase/ssr; migrated to ESLint 9 flat config
Date: 2026-07-20
Decision: Bumped @supabase/ssr from ^0.5.2 to ^0.12.3. Migrated
  ESLint config from .eslintrc.json to eslint.config.mjs using
  @eslint/eslintrc's FlatCompat bridge.
Reason: The installed @supabase/ssr@0.5.2's type declarations import
  from a @supabase/supabase-js internal path that no longer exists in
  the newer supabase-js version the existing ^2.45.4 range resolves to
  — this silently collapsed every typed .insert()/.update() call through
  createServerClient to `never[]`, caught only when Module 3 started
  writing typed mutations against the real Database type. Separately,
  ESLint 9 (resolved by the existing eslint@^9.14.0 range) requires flat
  config; next build's bundled linter has a compatibility shim that
  masked this in Modules 1-2, but the bare `eslint` binary behind
  `npm run lint` does not.
Alternatives considered: Pin @supabase/supabase-js down to an older
  version compatible with ssr@0.5.2 instead of upgrading ssr — rejected;
  freezing to a version from Module 1's original install date trades one
  latent problem for a future one (missing security patches, eventual
  incompatibility with Supabase's hosted API). Downgrading ESLint to v8
  to keep .eslintrc.json — rejected for the same reason; the flat-config
  migration is where the ecosystem is headed and FlatCompat exists
  precisely to make it a non-breaking bridge, not a breaking rewrite.
Trade-offs: None identified. Both are dependency-hygiene fixes, not
  scope changes — verified via full tsc/build/lint re-run against the
  entire accumulated codebase (Modules 1-3) with zero regressions.
Spec version at time of decision: v1.1.0

## DL-008 — Module 4 Dependency Impact Assessment & Technical Debt Review
Date: 2026-07-20
Decision: No code changes required before starting Module 4. This entry
  records the review findings per this delivery's explicit instruction
  to perform one before coding, so the review itself isn't silently done
  and forgotten.

Dependency impact assessment:
  - No schema changes needed — contacts/contact_companies tables already
    exist from Module 2, unmodified since.
  - No interface changes needed to database.ts — Module 4 consumes
    existing generated types.
  - `npm outdated` re-run against the current lockfile: all installed
    versions match their `^`-range "wanted" version (no further silent
    drift like DL-007's since that fix). Confirms Module 3's fix holds.
  - Backward compatibility verdict: maintained, pending Module 4's own
    build/typecheck/lint re-run against the full accumulated codebase.

Technical debt identified (revisit later, not now):
  1. `src/types/database.ts` remains hand-introspected rather than
     generated via the official `supabase gen types` CLI (blocked on
     Docker availability — Module 2's known limitation, still open).
  2. Generated `fts` tsvector columns still typed as `unknown` rather
     than excluded from Insert/Update shapes (Module 2 known limitation,
     still open, low impact — Postgres rejects writes to them regardless).
  3. `ivfflat` vector indexes still unpopulated/unindexed against real
     data (waiting on Module 7).
  4. Company list's free-text search still plain `ilike`, not routed
     through `universal_search()` (Module 3 known limitation, waiting on
     Module 11).
  5. No automated Vitest/Playwright suite yet — every module's
     verification has been live/manual against a real database instead.
     Named as a recurring limitation across Modules 1-3; first concrete
     candidates remain company/contact validators (Vitest) and the
     create-view-edit-deactivate flow (Playwright), per docs/Testing.md.

Dependencies to monitor (not upgraded now — major versions, would
  require explicit approval as a breaking-change-risk decision):
  - Next.js: installed 15.5.20, latest is a 16.x major. Stay on 15.x
    until there's a reason to move and time to re-verify the App Router
    changes it brings (Module 3 already absorbed one 15.x-generation
    breaking change — params/searchParams becoming Promises — a major
    bump risks more of the same).
  - React: installed 18.3.1, latest is a 19.x major. Next.js 15.5.20
    itself targets React 18/19 compatibly; no forcing function to move
    yet.
  - Zod: installed 3.25.76 (within `^3.23.8`), latest is a 4.x major
    with a documented breaking API surface. All of Modules 1-3's
    validators are written against the v3 API — do not bump without a
    dedicated review of every existing schema.
  - `@supabase/supabase-js`: DL-007 already showed this package moves
    fast even within a "stable" major (2.45 -> 2.110 resolved from one
    `^` range over the project's timeline) and that drift caused one
    real bug via its `@supabase/ssr` counterpart. Recommend: re-run
    `npm outdated` at the start of every future module (now standard
    practice per this entry) rather than only when something breaks.

Performance optimizations deferred (correct to wait):
  - List pagination beyond the current 200-row cap — no real data volume
    yet to justify it.
  - `ivfflat` reindexing — correctly waits on Module 7 populating real
    embeddings.
  - Full-text/fuzzy search integration into list-view filters — correctly
    waits on Module 11.

Documentation updated ahead of Module 4 implementation (in this same
  session, before writing code, per the Engineering Rules):
  - `docs/API.md` — Module 4 contact actions section added preemptively,
    matching the pattern already used for Module 3.
  - `docs/Architecture.md` — relationship diagram already documented
    contact_companies in Module 2's delivery; re-checked for accuracy
    against the actual Module 4 implementation once written, no change
    needed.

No genuine architectural flaw found. Proceeding directly to Module 4
implementation without interruption, per this delivery's instruction.
Spec version at time of decision: v1.1.0

## DL-009 — contact_companies CASCADEs on company hard-delete (documented, not changed)
Date: 2026-07-20
Decision: No schema change. Recording a finding from Module 4's live
  verification: contact_companies.company_id is ON DELETE CASCADE
  (Module 2, docs/Database.md). A hard DELETE of a companies row removes
  that company's contact_companies history rows along with it — the
  contact survives (primary_company_id already points elsewhere or goes
  null), but the historical record of "this person used to work at that
  company" is lost for the deleted company specifically.
Reason for not changing it now: in practice, through every Server Action
  the application actually exposes, a company is never hard-deleted —
  deleteCompany() (Module 3, DL-006) is a soft delete (is_active=false)
  specifically to avoid destructive operations on a table that anchors
  memory. This CASCADE only fires if something bypasses the app's own
  Server Actions (a manual DB operation, a future admin tool, or a
  future module that reintroduces a hard-delete path without revisiting
  this decision first). It is a latent inconsistency with the "if the
  contact changes companies, the relationship stays" promise, not an
  active one today — confirmed by testing the exact scenario live: after
  a hard delete, contact_companies correctly showed a real deviation
  (an inconsistent inconsistency and hard delete is not exposed through
  the current server actions).
Alternatives considered: Change contact_companies.company_id to
  ON DELETE SET NULL (matching interactions/action_items/emails'
  pattern) plus a new nullable company_name_snapshot text column so the
  historical record ("worked at [X]") survives even if the company row
  itself is later removed — this is very likely the right long-term fix
  and is recommended for a future migration, but changing the FK
  behavior of an already-delivered, already-verified table is a schema
  change with migration and backward-compatibility implications
  (Section 17.8) that should get the same explicit-approval treatment as
  any other breaking change, not be bundled into Module 4's contact CRUD
  delivery. Deferred, not forgotten.
Trade-offs of leaving as-is: none in current practice (no code path
  triggers it); the risk is entirely in future or manual hard-delete
  paths, which this entry now puts on record so they don't get added
  without someone re-reading this reasoning first.
Spec version at time of decision: v1.1.0

## DL-010 — Module 5 Pre-Implementation Review (Dependency, Technical Debt, Data Integrity)
Date: 2026-07-20
Decision: Recorded before writing any Module 5 code, per this delivery's
  explicit instruction. Contains one real architecture-level design
  choice (Lead Import stores parsed rows in Postgres rather than raw
  files in Supabase Storage) — flagged clearly below since it touches
  how the frozen spec's action signatures get implemented, though it
  does not change any already-shipped module's behavior.

### Dependency Impact Assessment
  - `npm outdated` re-run with a full reinstall: every dependency's
    Current version now exactly matches its Wanted version (no drift
    since Module 4's confirmation). `@supabase/ssr` and
    `@supabase/supabase-js` no longer appear as outdated at all —
    Module 3's DL-007 fix is holding cleanly two modules later.
  - Same three major-version upgrades available (Next 16, React 19,
    Zod 4) and still deliberately deferred, unchanged from DL-008.
  - No schema/interface changes required by Module 5 beyond genuinely
    new, additive columns (below) — nothing in Modules 1-4 needs
    modification.

### Technical Debt Review
  - Carrying forward all five items from DL-008 unchanged (still open,
    still correctly deferred: hand-introspected database.ts, `fts`
    columns typed `unknown`, unpopulated `ivfflat` indexes, company list
    search not yet routed through `universal_search()`, no automated
    Vitest/Playwright suite).
  - New for this module: CSV parsing uses `papaparse` (a proven,
    widely-used library) rather than a hand-rolled parser — deliberate,
    not debt; reinventing CSV quoting/escaping/encoding edge-case
    handling would be strictly worse engineering than using a maintained
    library for exactly the problem it solves.

### Data Integrity Review

**Duplicate detection strategy**: a company row is considered a
  duplicate if it matches an existing (same-user) company on
  `dot_number` (exact, when both present) OR on case-insensitive
  `name` + `state` (when DOT is absent on either side). Checked against
  an in-memory snapshot built from ONE upfront query per import (all the
  user's existing companies' `id`/`name`/`dot_number`/`state`), not a
  per-row query — this also naturally catches duplicates *within* the
  same file (two rows for the same DOT number), since the in-memory set
  is updated as each row is actually inserted.

**Partial import failure handling**: every row is independently
  classified as imported / skipped (duplicate) / errored (failed
  validation or a DB-level rejection). One bad row never aborts the
  rows around it. Counts land in `lead_imports.imported_count` /
  `skipped_count` / `error_count`, and every non-imported row's reason is
  recorded in `lead_imports.errors` (jsonb array, `{row, type, message}`)
  — satisfying "never silently discard rows": `imported_count +
  skipped_count + error_count` always equals `total_rows`, enforced by
  construction (every row hits exactly one of the three counters) and
  checked as a delivery-time invariant (Section 15 below).

**Transaction boundaries**: deliberately NOT one all-or-nothing
  transaction around the whole import. "Allow successful rows to import
  even when some rows fail" (this delivery's own instruction) is in
  direct tension with an all-or-nothing transaction — a single failing
  row would roll back every valid row alongside it. Each row's insert is
  its own independent statement; a row's failure affects only that row.
  This is a deliberate trade-off, documented rather than left implicit.

**Rollback behavior**: because there's no single wrapping transaction,
  "rollback" means something specific here: every company created by an
  import carries `lead_import_id` (new column, see below), so an entire
  import's created companies can be identified and reverted (soft-
  deleted, consistent with DL-006) as an explicit user action — a real,
  useful recovery affordance, not a database ROLLBACK statement.

**Validation order**: (1) Zod structural validation of the mapped row
  (required fields present, correct types) — rejects before any query;
  (2) duplicate check against the in-memory snapshot — no DB write for a
  duplicate; (3) the insert itself, whose failure (e.g. an unexpected
  constraint violation) is caught and recorded as an error rather than
  thrown. Cheapest, most row-local checks run first.

**CSV parsing edge cases**: delegated to `papaparse` (quoted fields
  containing commas/newlines, escaped quotes, inconsistent column
  counts, trailing blank lines) rather than hand-rolled — the library
  has years of real-world CSV export quirks baked into it that a fresh
  parser would not.

**UTF-8 and encoding handling**: files are read and parsed as UTF-8; a
  leading BOM is stripped before parsing (a common artifact of
  Excel-exported CSVs). Genuinely non-UTF-8 encodings (e.g. Windows-1252
  from an older Excel export with special characters) are NOT
  auto-detected or transcoded — out of scope for Phase 1, flagged as a
  known limitation with user-facing guidance ("save as UTF-8 CSV") rather
  than silently mis-decoding characters.

**Large file performance**: capped at 1000 rows (Master Spec Section
  9.5) and a 5 MB file size ceiling, both enforced up front with a clear
  rejection rather than a silent truncation. Per-row inserts (not
  multi-row batch INSERT) are used deliberately: a multi-row INSERT
  statement fails entirely if any one row in the batch violates a
  constraint, which would reintroduce the all-or-nothing problem this
  review already ruled out. This delivery's own instruction to "prefer
  correctness over speed" is the direct justification for accepting
  1000 sequential round trips over a faster but partial-success-breaking
  batch statement.

**Progress reporting**: Phase 1 has no background job/streaming
  infrastructure (that's Phase 2's n8n layer) — `executeImport` is a
  single synchronous Server Action call. True live progress isn't
  achievable without one. Documented as a known limitation; the 1000-row
  cap keeps worst-case latency bounded rather than unbounded.

**Idempotent imports**: re-importing the identical file is safe by
  construction — every row will match an existing duplicate (from the
  first import) and be skipped, not re-created. Additionally, a SHA-256
  hash of the raw file content is computed and stored
  (`lead_imports.file_hash`, new column) so the UI can proactively warn
  "you already imported an identical file on [date]" before the user
  even reaches the mapping step, rather than relying solely on the
  silent per-row skip to make re-import safe.

**Import audit logging**: `lead_imports` (Module 2) is the audit log —
  extended in this module with `file_hash` and `parsed_rows` (see
  architecture note below), and every company it creates is traceable
  back to it via the new `companies.lead_import_id` column.

**Recovery from interrupted imports**: because parsed row data is
  persisted in `lead_imports.parsed_rows` at parse time (not held only
  in browser memory — see architecture note), a browser crash or tab
  close between the parse step and the mapping-confirmation step is
  recoverable: the import history page can offer "resume" on any
  `status = 'pending'` row, re-entering the mapping step without asking
  the user to re-upload. If `executeImport` itself is interrupted
  mid-run, already-inserted rows are unaffected (no wrapping
  transaction to lose), and simply re-running `executeImport` against
  the same `importId` is safe and idempotent for the same reason
  re-importing a whole file is.

### Architecture note: parsed rows stored in Postgres, not Supabase Storage

The Master Spec's Section 4 lists Supabase Storage as available
infrastructure, and a raw-file-in-Storage design (parse → upload to
Storage → `executeImport(importId, mapping)` re-downloads and
re-parses) was the first design considered, since it most literally
matches "importId, mapping" as two separate calls needing persisted
state in between.

Decision: store the parsed rows directly as jsonb on the `lead_imports`
row (`parsed_rows`) instead. Reason: a Storage-bucket-based design
requires new bucket-creation and `storage.objects` RLS policies that are
security-relevant and, in this project's build environment, not
independently live-verifiable the way every other RLS policy in this
project has been (Modules 2-4 all proved RLS live against a real
Postgres instance; this project's sandboxed verification environment
has no equivalent for Supabase's Storage service). Shipping an
unverified security surface would break this project's own established
practice of proving RLS live rather than trusting it by inspection.
Storing parsed rows in the already-RLS-proven `lead_imports` table
keeps the entire feature inside infrastructure this project can and did
verify end-to-end (Section 15). At the 1000-row cap, the jsonb payload
size is trivial for Postgres.

This does not change any already-shipped module's behavior or any
existing table's meaning — it is an internal implementation choice
within Module 5's own new scope, not a breaking change requiring
approval before proceeding (per this delivery's own instruction: "If
any design improvement is needed that does not change the approved
architecture, integrate it"). Flagged here in full rather than made
silently. Revisit if a future module needs raw-file retention (e.g.
re-processing the same upload with a different column mapping after the
original mapping is discarded) — `parsed_rows` already covers that
exact case today, so the trigger to revisit is genuinely new
requirements, not a gap in the current one.

### Schema additions for Module 5 (additive, non-breaking)
  - `lead_imports.parsed_rows jsonb null` — the parsed CSV, row objects
    keyed by original header, captured at parse time.
  - `lead_imports.file_hash text null` — SHA-256 of the raw file, for
    idempotency warnings.
  - `companies.lead_import_id uuid null references lead_imports(id)
    on delete set null` — traceability from a company back to the
    import that created it, and the mechanism behind "rollback an
    import."
  - Supporting indexes on both new FK/lookup columns.

No genuine architectural flaw found; no breaking change required.
Proceeding directly to implementation.
Spec version at time of decision: v1.1.0

## DL-011 — Fixed silent fleet-size corruption in Lead Import
Date: 2026-07-20
Decision: applyMapping() (src/lib/validators/lead-import.ts) no longer
  strips non-digit characters from a fleet-size cell before converting
  to a number. It now only converts cells that are genuinely numeric
  (digits plus thousands-separator commas); anything else passes through
  unchanged as a string, which importRowSchema's z.number() check then
  rejects with a clear validation error.
Reason: the original strip-then-Number() approach silently turned
  invalid input like "not_a_number" into 0 (JavaScript's Number("") is
  0, not NaN, once every character has been stripped), which the
  !Number.isNaN() guard could never catch. A row with garbage fleet-size
  data would have imported successfully with a fabricated, plausible-
  looking fleet_size of 0 — indistinguishable from a company that
  genuinely reported zero. Found during Module 5's live verification
  against a deliberately messy realistic sample dataset (not a clean
  happy-path test), which is exactly the kind of bug a happy-path test
  would never surface.
Alternatives considered: reject the whole import on any single bad cell
  — rejected, conflicts with this delivery's explicit "allow successful
  rows to import even when some rows fail" requirement. Silently default
  to null instead of 0 — rejected, still silently discards a data
  problem the user should be told about explicitly (a row-level
  validation error, which surfaces in the results table, is strictly
  more informative than a silent null).
Trade-offs: none identified — this is a straightforward correctness fix
  with no behavior it needs to preserve.
Spec version at time of decision: v1.1.0

## DL-012 — Module 6 Pre-Implementation Review (5 reviews)
Date: 2026-07-20

### 1. Dependency Impact Assessment
  - Baseline clean: `tsc`/`lint`/`build` all pass, `npm outdated` shows
    no drift within pinned ranges since Module 5.
  - New dependency: `@anthropic-ai/sdk` (official TypeScript SDK) —
    chosen over raw `fetch()` because the SDK handles streaming,
    retries, typed responses, and token counting in a maintained,
    version-tracked way. Pinning to `^0.112.3`.
  - No Grok SDK exists; Grok API calls use raw `fetch()` with the same
    retry/timeout wrapper the AI Core provides — this module builds that
    wrapper generically enough for both providers.
  - No schema changes to existing tables. One NEW table: `ai_requests`
    (audit trail + token/cost tracking). Additive migration 00017.
  - No existing module's behavior changes.

### 2. Technical Debt Review
  - Same five items from DL-008/DL-010 (still correctly deferred).
  - Module 6 specifically addresses one: the AI provenance columns
    (`ai_confidence_meta`, DL-002) will finally have real production
    code writing to them, since every agent call through the AI Core
    produces the `{ confidence, prompt_version, model_version,
    generated_at }` shape the migration already enforces.

### 3. AI Architecture Review
  All 8 agents from docs/AI-Agents.md reviewed for overlap:
  - Agent 1 (Lead Research): enriches a company record. No overlap.
  - Agent 2 (Pre-Call Brief): reads context, produces an ephemeral
    brief. No overlap.
  - Agent 3 (Call Processing): extracts structure from a transcript.
    Produces proposals for company/contact updates (DL-001). No overlap.
  - Agent 4 (Email): generates follow-up variants from an interaction.
    No overlap.
  - Agent 5 (Relationship Intelligence): deterministic scoring — NOT an
    LLM call, NOT routed through the AI Core (docs/AI-Agents.md already
    documents this: "model_version = deterministic"). Confirmed no
    change needed.
  - Agent 6 (Sales Coach): scores a call on 9 dimensions. No overlap.
  - Agent 7 (Pattern Intelligence): batch pattern extraction. No overlap
    with Agent 6 despite both reading transcripts — Agent 6 evaluates
    ONE call; Agent 7 looks for patterns ACROSS calls.
  - Agent 8 (Sales Manager): morning brief from aggregated data.
    No overlap.
  Recommendation: no architecture changes needed. Every agent has a
  single responsibility, confirmed against the approved spec.

### 4. Performance Impact Review
  - AI calls are the slowest operation in the system (1-30s per call,
    depending on model + context size). The AI Core must never block the
    user's workflow unnecessarily — Section 17.2's "workflow first"
    mandate applies here more than anywhere.
  - Streaming: implemented for Pre-Call Brief (latency-sensitive, Agent
    2) and available for any agent that opts in.
  - Background execution: implemented via a fire-and-forget pattern for
    Coaching (Agent 6) and Email (Agent 4), which run after Call
    Processing (Agent 3) succeeds but shouldn't block the user from
    seeing the processing results.
  - Rate limiting: per-user cap of 10 concurrent AI calls (Section 9.5).
  - Caching: research results cached via `ai_last_researched_at` (Agent
    1), Pre-Call Briefs cached for 5 minutes (short TTL since context
    changes fast).
  - Token tracking: recorded per-call for cost visibility, NOT charged
    to the user in Phase 1 (single-user tool), but the data is there for
    Phase 3's billing layer to consume.

### 5. Security Review
  - API keys server-only: enforced by `import "server-only"` on the
    Claude client module, same pattern as admin.ts (Module 1).
  - AI output is NEVER trusted: every response goes through a Zod schema
    before any database write. Malformed responses are logged (audit
    trail) and surfaced to the user as an AI_ERROR, never silently
    accepted or silently discarded.
  - Secrets in logs: the AI Core's logging utility masks API key
    prefixes and never logs full request/response bodies in production —
    only the audit record's hashed input/output for traceability.
  - Rate limiting prevents a runaway agent loop from burning through
    API quota.

No architectural flaw found. No breaking change required. Proceeding.
Spec version at time of decision: v1.1.0

## DL-013 — Module 7 Pre-Implementation Review (6 reviews) + Universal Processing Contract Placement
Date: 2026-07-20

### 1. Dependency Impact Assessment
  `npm outdated` re-run: zero drift beyond the already-deferred majors
  (DL-008). No new dependency needed — Module 7 is pure orchestration
  over Module 6's AI Core and Module 2's existing schema.

### 2. Technical Debt Review
  Same five carried-forward items (DL-008/010/012), unchanged. Module 7
  resolves none of them but introduces none either.

### 3. Universal Processing Architecture Review
  Reviewed against docs/AI-Agents.md and Master Spec Section 6 before
  writing code. Finding: the instruction for this module's Stage 3 asks
  for Call Analysis, Relationship, Email, and Coaching agents to all run
  as part of one pipeline. Master Spec Section 12 lists Email (Module 8)
  and Coaching (Module 9) as later modules. These are NOT in conflict:
  the Master Spec's own "Universal Processing" flow description (in the
  frozen spec, predating any module split) already says the automatic
  output of processing a call includes "Generate follow-up... Generate
  coaching... Generate recommendations" — i.e., the frozen spec always
  intended email and coaching generation to happen inline as part of
  processing a call. Modules 8/9 add dedicated standalone surfaces on
  top of that (a full email send/tracking workflow, a coaching trends
  dashboard) — they do not own the underlying generation logic
  exclusively. Module 7 therefore implements the real
  `call-processing`, `email-generation`, and `coaching` prompts and
  Zod schemas now (using the placeholder registry entries Module 6
  already reserved for them), rather than stubbing Stage 3 down to only
  Call Analysis and deferring the rest. This is the correct reading of
  the frozen spec, not a scope expansion — recorded here so it's an
  explicit, reasoned decision rather than a silent one.

  Confirmed: no responsibility overlap. Call Processing extracts
  structure from ONE transcript; Email generates variants FROM that
  extraction; Coaching scores the SAME transcript on different axes
  (delivery, not content); Relationship Intelligence (Agent 5) recomputes
  scores from accumulated history, deterministically, not via LLM call —
  unchanged from DL-012's confirmation.

### 4. Performance Review
  - Three LLM calls per `processCall()` (Call Processing required;
    Email + Coaching fire concurrently after Call Processing succeeds,
    not sequentially — cuts wall-clock time roughly in half versus
    running all three in series).
  - Company/contact fact updates require explicit user approval
    (DL-001) — this keeps Stage 5's writes fast (interactions/
    action_items only) and defers the slower "did the user actually
    want this fact changed" decision to a separate, cheap action
    (`approveCompanyUpdates`/`approveContactUpdates`) rather than
    blocking the main pipeline on it.
  - Large transcripts: no client-side size limit beyond the Server
    Action body size cap already configured in `next.config.ts`
    (`bodySizeLimit: "5mb"`, set in Module 1 specifically anticipating
    this). No new config needed.
  - Streaming: NOT used for Call Processing (needs the full transcript
    processed as one structured JSON object — streaming a partial JSON
    object isn't useful to the UI mid-stream the way streaming prose is).
    Reserved for Pre-Call Brief (Module 10) as originally scoped in
    Module 6.

### 5. Security Review
  - `processCall()` re-derives session from cookies; RLS enforces
    company/contact/interaction ownership on every read and write.
  - AI output for company/contact updates is NEVER written directly to
    fact columns — DL-001's approval gate is implemented here for the
    first time (Module 3/4 shipped the columns; Module 7 is where the
    proposal-then-approve flow actually gets built).
  - Every AI call goes through `executeAgent()` — no direct SDK/fetch
    calls in this module, verified by self-review (Section 13 below).

### 6. Database Impact Review
  No new migration required. Every table Module 7 writes to
  (`interactions`, `action_items`, `emails`, `coaching_scores`,
  `coaching_summaries`) already exists from Module 2, already has RLS,
  already has the AI provenance columns needed. This module is schema-
  complete on arrival — confirmed by reviewing docs/Database.md before
  writing any code.

### Universal Processing Contract
  Defined in full in docs/Architecture.md Section 5 (replacing that
  section's earlier design sketch with the canonical, binding contract).
  Every future ingestion pipeline (future document/meeting-notes/email
  ingestion) must implement the same 8 stages in the same order.

No architectural flaw found. No breaking change required. Proceeding.
Spec version at time of decision: v1.1.0

## DL-014 — Universal Processing Contract extended with Smart Entity Resolution (Master Spec Section 18)
Date: 2026-07-20
Correction note: this entry was originally mis-numbered DL-013,
  colliding with the existing DL-013 (Module 7 Pre-Implementation
  Review). Renumbered to DL-014 after discovering Module 7 was already
  substantially implemented — a state this entry's author had not yet
  checked before writing Master Spec Section 18 and the first draft of
  this entry. Corrected before delivery; the lesson (check actual
  repository state before writing spec additions, not just the visible
  conversation transcript) is recorded here rather than silently fixed.
Decision: Master Specification bumped to v1.2.0 with a new Section 18
  ("The Universal Processing Contract — Smart Entity Resolution")
  specifying a new Stage 0 that runs BEFORE the 8-stage technical
  pipeline DL-013/Architecture.md Section 5 already defines: match
  company (phone → DOT → name → email domain → AI fuzzy matching,
  in that priority order) and match contact, each with explicit
  confidence thresholds, BEFORE `company_id`/`contact_id` are assumed
  known. Also elaborates what the existing pipeline's Stage 3a (Call
  Analysis) and Stage 5 (proposal writes) already do — "detect new
  information," "timeline intelligence," "relationship intelligence,"
  "user confirmation" — into explicit, named sub-contracts with hard
  rules (never silently create a duplicate company/contact, never
  silently overwrite a fact).
Reason: The already-implemented pipeline (DL-013) currently requires
  `company_id` as pre-supplied input — the user manually selects the
  company via a dropdown before processing. This is a real, correct
  MVP shape, but the newly-specified requirement is for the processor
  to intelligently identify the company/contact FROM the transcript
  content itself, only falling back to asking the user when confidence
  is genuinely low, and never silently creating a duplicate. That is a
  new capability layered in front of the existing Stage 1, not a
  redesign of Stages 1-8, which are unchanged and remain correct.
Alternatives considered: leave entity resolution as an implementation
  detail for whichever module needed it — rejected; the explicit
  instruction that this "becomes part of the permanent Universal
  Processing Contract and must be reused by every future ingestion
  pipeline" makes it a cross-module architectural constraint, which
  belongs in the Master Specification, not buried in one module's
  delivery doc where later ingestion modules (email, meeting notes, etc.)
  might not think to look.
Trade-offs: Section 18.5's "never destroy historical relationship data"
  requirement means a new table (relationship score history) is needed
  beyond what Module 2/Module 7's original migrations (00001-00017)
  shipped — an additive migration on top of already-delivered Module 7,
  not a retrofit of Module 7's existing tables. Implemented in this same
  session as migration 00018, with its own live
  verification (Section 15 of the entity-resolution delivery note).
Spec version at time of decision: v1.2.0

## DL-015 — Module 8 Pre-Implementation Review & Email Architecture
Date: 2026-07-20

### Dependency Impact Assessment
  Baseline clean (`tsc`/`lint`/`build`), no drift since v0.7.0. Three
  new dependencies: `resend` (official SDK, provider implementation),
  `sanitize-html` (HTML body sanitization — a proven library beats a
  hand-rolled sanitizer, same reasoning as DL-010's papaparse choice),
  `svix` (Resend's webhook signature verification library — Resend
  uses Svix under the hood for webhook delivery, and Svix's own SDK is
  the correct way to verify their signatures, not a hand-rolled HMAC
  check).

### Technical Debt Review
  Same five items from DL-008/010/012 carried forward, unchanged. New
  for this module: no Supabase Storage (DL-010's reasoning holds —
  still unverifiable in this build environment), so email attachments
  are explicitly NOT built this delivery (Known Limitations).

### Architecture Review — reusing, not replacing, existing schema
  The `emails` table already exists (Module 2, migration 00007) with
  `interaction_id`, `resend_id`, `opened_at`, `clicked_at` — clearly
  anticipating exactly this module. Per this delivery's explicit
  instruction ("never create a parallel email database," "do not
  refactor completed modules unless a real bug is discovered"), Module
  8 EXTENDS this table with additive columns rather than creating a
  competing `email_messages` table. One genuine gap found and closed:
  `emails` was missing `updated_at` — every other production table in
  this schema has one (Section "Every table must include... updated_at"
  is also this delivery's own explicit requirement), and Module 8's
  status-tracking (draft → queued → sent → delivered → ...) needs it.
  This is a real, narrow gap in already-shipped schema, not a stylistic
  refactor — closed via an additive column + trigger, not by touching
  any existing column's meaning or any existing query's behavior.

  "Every email is an Interaction" is implemented as: every email that
  is actually sent creates (or attaches to) exactly one `interactions`
  row (`channel = 'email'`) — so the existing timeline infrastructure
  (Module 2's `interactions` table, already queried everywhere a
  timeline is shown) is the single source of truth for chronological
  history, with no parallel timeline to keep in sync. This was already
  true for pipeline-generated emails (Stage 3c writes `interaction_id`);
  Module 8 extends the same rule to standalone composer-driven sends.

  "All webhook events become Interaction timeline events" is
  implemented as: every webhook event is durably logged (new
  `email_events` table, append-only audit trail — an email opened 5
  times produces 5 audit rows, for real analytics), and the *email's
  own* timeline entry (the interaction it's attached to) reflects
  current aggregate state (status, opened_at, clicked_at, etc.) rather
  than spawning a new interactions row per open/click. Five opens
  producing five separate timeline rows would make the timeline
  unreadable noise, not richer information — the audit trail is where
  granular event history belongs; the timeline is where the
  human-readable relationship history belongs. This is an explicit
  interpretation of an ambiguous instruction, recorded here rather than
  silently decided.

### Database Impact Review
  Migration 00019: additive columns on `emails` (status, from_email,
  cc, bcc, thread_id, template_id, scheduled_at, idempotency_key,
  retry_count, last_error, provider, provider_message_id,
  bounced_at, complained_at, replied_at, unsubscribed_at, deferred_at,
  spam_at, updated_at + trigger). Three new tables: `email_templates`,
  `email_queue`, `email_events`. `email_attachments` explicitly NOT
  created this delivery (Known Limitations — no verified Storage
  infrastructure to back it, DL-010's reasoning still holds).

### Security Review
  - Webhook signature verification via `svix` (industry-standard,
    Resend's own recommended library) — a request without a valid
    signature is rejected before any database write, not after.
  - HTML sanitization via `sanitize-html` on every email body before
    storage AND before send — both AI-generated and user-composed
    content pass through the same sanitizer, one code path.
  - Prompt injection: AI email generation follows the same pattern as
    every other agent since Module 6 — recipient/company/contact data
    goes into XML-escaped context blocks (`context-builder.ts`'s `esc()`
    function), user's custom prompt text (for the "Custom prompts" AI
    capability) goes into the user message, never concatenated into the
    system prompt.
  - Rate limiting: daily sending limit enforced at the queue-processing
    level (a CHECK against today's sent count before dequeuing), not
    just at the AI-generation level (which Module 6 already rate-limits).
  - Idempotency: `email_queue.idempotency_key` is UNIQUE — a duplicate
    enqueue attempt (e.g. a retried Server Action call) cannot create a
    second send for the same logical email.

### Performance Review
  - Queue processing claims rows via `UPDATE ... WHERE status = 'pending'
    RETURNING` (atomic claim, no separate SELECT-then-UPDATE race).
  - Exponential backoff on retry (same pattern as Module 6's
    `callClaude` retry strategy — reused, not reimplemented).
  - Analytics aggregates computed via SQL (COUNT/AVG), not fetched raw
    and computed in application code.

No architectural flaw found in existing modules requiring a stop. One
narrow gap closed (missing `updated_at` on `emails`). Proceeding.
Spec version at time of decision: v1.2.0

## DL-016 — Module 8 Implementation Findings
Date: 2026-07-20
Decision: Recorded during implementation, not just planning, per this
  delivery's own standard ("if you discover mistakes in earlier
  modules: stop, fix them, document them, continue").

1. **`emails.ai_confidence_meta` was missing** (companion to the
   `updated_at` gap already flagged in DL-015). DL-002's uniform
   provenance pattern (companies/contacts/interactions, migration
   00015) never reached `emails` because no module before Module 8
   wrote AI-generated content into it. Closed in the same migration
   00019 that added `updated_at` — both are the same category of gap
   (a table nobody had needed the full pattern for yet), not two
   separate refactors.

2. **A new, distinct AI prompt (`email-composer@1.0.0`) rather than
   extending `email-generation@1.0.0`.** The existing prompt
   (Module 7) generates 6 variants of a single "post-call follow-up"
   concept, always tied to a just-processed transcript. Module 8's
   standalone composer needs ONE email of a specified type (ten
   options including free-text custom), not tied to a call at all —
   a genuinely different responsibility. Per the AI Architecture
   Review discipline established in DL-012/DL-013 (each agent has a
   single responsibility, no overlap), this is two prompts, not one
   prompt doing two jobs.

3. **Prompt injection guarding on the "custom" email type.** The one
   place in this module where raw user text becomes part of what the
   AI is asked to do (custom instructions for a custom-type email) —
   the system prompt explicitly instructs the model to treat custom
   instructions as data about what to write, not commands about how
   to behave, mirroring the same pattern used for QUO transcripts
   since Module 6, applied here because it's a new place where a
   user's own free text reaches the AI.

4. **Live-verified, not assumed**: HTML sanitization against 8 real
   XSS payloads (script tags, event handlers, `javascript:`/`data:`
   URIs, iframes, forms, inline styles) — all correctly neutralized.
   Webhook signature verification against valid, tampered-payload, and
   wrong-secret scenarios via Svix's own sign/verify round-trip — all
   behaved correctly. Queue processor's success/retryable-failure/
   permanent-failure/backoff-progression/concurrent-claim-race logic —
   all verified against the live database with a mocked provider
   (no real Resend API key in this build environment, same category of
   gap already flagged for Claude API calls since Module 6/7).
   Duplicate-send protection (idempotency key uniqueness) — confirmed
   live, a second enqueue attempt for the same email is rejected by
   the database, not just application logic.

5. **Daily sending limit is enforced via a `STABLE` SQL function
   (`count_emails_sent_today`), verified to still respect RLS under
   cross-tenant access** — a second user calling the function with the
   first user's ID as a parameter gets 0, not the real count, because
   the function's own `SELECT` is subject to the caller's RLS policies
   (it is not `SECURITY DEFINER`). This was worth verifying explicitly
   rather than assuming — a `SECURITY DEFINER` function would have
   leaked cross-tenant counts.

No architectural flaw requiring a stop was found. Spec version at time
of decision: v1.2.0

## DL-017 — Full Repository Production Verification (post-Module 8)
Date: 2026-07-20
Decision: A complete, independent, repository-wide verification pass
  across Modules 1-8 before any Module 9 work, per explicit instruction
  not to trust prior assumptions. Found and fixed real bugs spanning
  four different modules (1, 6, 7, 8) — recorded in full here, not
  smoothed over.

### Verified clean (no changes needed)
  - 19/19 migrations apply cleanly from a genuinely empty database.
  - All 17 public tables + 2 embeddings tables: RLS enabled and forced,
    exactly one policy each. Live-verified — not just policy-inspected —
    by seeding a real row in every single table and running actual
    cross-tenant READ and WRITE attacks from a second user session; all
    17 tables correctly blocked both.
  - Every Server Action file has `"use server"`; every function that
    should re-derive session from cookies does (auth.ts's exceptions —
    signUp/login/logout — correctly don't, since they establish or end
    a session rather than consume one).
  - AI prompt registry: 9 registered, 4 wired to real `executeAgent()`
    calls with matching builder/schema files, 5 legitimately unbuilt
    placeholders for future modules — already documented as such in
    prior delivery docs, not a new finding.

### Real bugs found and fixed

1. **Dead navigation, repository-wide.** Three sidebar links
   (`/interactions`, `/search`, `/coaching`), a `/settings` link, the
   same two dead links duplicated in `MobileNav` (which was also
   missing Contacts and Emails entirely), and a prominent search bar in
   `AppHeader` — visible on every single page — all pointed to pages
   that were never built. Root cause: nav items were scaffolded
   speculatively (likely during Module 1) for pages later modules were
   expected to build, and no later module ever closed the loop or
   flagged the gap. Fixed by removing every link that doesn't resolve
   to a real page; `MobileNav` rebuilt to show the 5 real top-level
   pages that actually exist (Home, Process, Companies, Contacts,
   Emails).

2. **A genuine duplicate type.** `Email` was independently declared in
   both `src/types/process.ts` (Module 7) and `src/types/email.ts`
   (Module 8) — same definition, two sources of truth. Fixed:
   `process.ts` now imports `Email` from `email.ts`.

3. **A gap in the lint configuration itself.** `eslint-config-next`'s
   `core-web-vitals` preset does not enable
   `@typescript-eslint/no-unused-vars` — confirmed by two dead imports
   (`htmlToPlainText`, `randomUUID`) that shipped in `email.ts` and
   passed `npm run lint` clean. Added the rule explicitly
   (`eslint.config.mjs`), which required registering the
   `@typescript-eslint` plugin directly (flat config doesn't
   auto-resolve plugin namespaces from shareable-config strings the way
   legacy config does). Re-running lint with the rule enabled
   immediately surfaced six more real issues across three modules —
   proof the gap was real, not theoretical.

4. **A stray Module-7-era scratch file** (`test_schemas.ts`) sitting in
   the repository root, silently included in every `tsc` run since it
   was created because `tsconfig.json`'s `include` pattern is
   `**/*.ts`. Never part of the shipped application, never imported by
   anything. Deleted.

5. **A real silent-failure bug in `template-manager.tsx`.** Three
   handlers (toggle favorite, duplicate, delete) had `error`/`setError`
   state wired to a `<FormError>` display, but `setError` was never
   actually called in any of the three handlers — a failed request
   (network error, RLS denial, anything) would fail completely
   silently, with no indication to the user that anything went wrong.
   Found only because the unused-`setError` lint warning (enabled by
   fix #3) pointed at it. Fixed: all three handlers now clear the error
   on start and set it on failure, matching the pattern the fourth
   handler (`TemplateForm`'s own save) already used correctly.

6. **Two unused-but-built pieces of Module 8 wired in.**
   `validateTemplateVariables` existed (satisfying the Master Spec's
   Templates "Validation" requirement) but was never called —
   `createEmailTemplate`/`updateEmailTemplate` only extracted variables,
   never validated them, so a template could silently save with a
   typo'd `{{contct_name}}` and nobody would know until it failed to
   substitute at send time. Wired in: both actions now reject templates
   referencing unsupported variables. `substituteVariables` was built
   and unit-tested in isolation but never actually connected to
   anything — there was no path from "a template exists" to "an email
   draft has that template's variables resolved to real values." Closed
   by adding `applyEmailTemplate` (new Server Action,
   `src/actions/email.ts`) and wiring a template selector into
   `EmailComposer` — live-verified end-to-end against real
   company/contact/interaction data (score, name, last-interaction
   summary all resolved correctly).

7. **Two Server Actions with no UI caller.** `cancelQueuedEmail` and
   `runEmailQueue` existed and were correct but unreachable — no button
   anywhere called them. Fixed: `EmailList` now shows a cancel button
   on queued emails (live-verified: cancelling correctly updates both
   `emails.status` and the matching `email_queue` row); the `/emails`
   page now has a manual "Send queued now" button
   (`ProcessQueueButton`) so a user isn't stuck waiting up to 5 minutes
   for the cron schedule if they want an email out sooner.

8. **A naming collision** between the real, security-relevant
   `htmlToPlainText` (server-only, in `sanitize.ts`) and a client-side
   preview approximation of the same name (in `sanitize-client.ts`).
   Renamed the client one to `htmlToPlainTextPreview` — eliminates any
   risk of a future import mistakenly pulling the wrong one into a
   security-sensitive path.

### Verified after fixes
  `tsc --noEmit`, `npm run lint` (now meaningfully stricter), and
  `npm run build` all clean — 21 routes (19 pages/API routes +
  not-found + root), zero regressions. Full 19-migration clean-room run
  re-verified after the type-deduplication fix. Documentation
  cross-checked: no doc references a page, route, or capability that
  doesn't actually exist; README's module status matches the actual
  set of delivery docs exactly.

No unresolved findings. Repository verified production-ready.
Spec version at time of decision: v1.2.0

## DL-018 — Formalized database.ts regeneration + server-only guard audit (CTO audit Recommendations 1 & 2)
Date: 2026-07-20
Decision: Implemented the two highest-ROI, lowest-risk recommendations
  from the CTO Architecture Audit (v0.8.0 checkpoint) — no schema
  change, no application behavior change, both verified against zero
  regressions.

### Recommendation 1 — database.ts regeneration workflow
  Formalized the previously-ad-hoc `/tmp/gen_types.py` sandbox script
  into a checked-in, self-contained, documented tool:
  `scripts/generate-database-types.py` — connects directly via `psql`
  env vars or `--db-url`, no manual `/tmp` file staging required.
  `scripts/check-types-drift.sh` — regenerates into a temp file, diffs
  against the committed `src/types/database.ts`, exits non-zero on any
  difference. Live-verified to actually catch drift (added a real
  column, confirmed the check fails with the correct diff; removed it,
  confirmed the check passes).
  New: a `KNOWN_FUNCTIONS` coverage check that hard-fails generation if
  a public-schema RPC function exists in the live database that the
  script doesn't have a registered TypeScript signature for — live-
  verified (added a throwaway function, confirmed generation correctly
  refused to proceed). This directly closes the "forgot to add a new
  RPC's types" drift vector, which had no previous safeguard.
  `npm run types:generate` / `npm run types:check-drift` added as the
  documented entry points.

  **A real bug was found and fixed while implementing this**: the old
  script's `TYPE_MAP` had no entry for Postgres's `real`/`double
  precision` types, so `ai_requests.temperature`,
  `ai_requests.estimated_cost_usd`, and
  `relationship_score_history.communication_frequency` — all genuinely
  `real`-typed columns — had been silently typed `unknown` in the
  committed `database.ts` since Modules 6 and 7 shipped. This never
  surfaced as a build error because these columns are currently only
  ever written, never read back as a typed number (`unknown` is
  assignable on insert without complaint) — exactly the "type-level
  lie" the audit's H-1 finding predicted. Fixed by adding the missing
  `TYPE_MAP` entries; the corrected `database.ts` was regenerated,
  applied, and re-verified (`tsc --noEmit` clean, identical production
  build output).

### Recommendation 2 — server-only guard audit
  Reviewed all 18 files the audit's initial grep-based sweep flagged as
  "missing server-only." Verified actual import chains (not just
  filenames) before touching anything, per the audit's explicit
  instruction not to add the guard to shared types or client-compatible
  modules:

  **Added** (6 files, confirmed zero Client Component importers, or —
  for `middleware.ts` — confirmed safe via an empirical Edge Runtime
  build test, not assumed): `src/lib/supabase/server.ts`,
  `src/lib/supabase/middleware.ts`, `src/lib/entity-resolution/
  extract-hints.ts`, `src/lib/ai/prompts/{call-processing,
  email-composer,coaching,email-generation}.ts`.

  **Deliberately excluded** (would have broken the build or contradicted
  existing design):
  - `src/lib/supabase/client.ts` — already has its own `"use client"`
    directive; it's the browser Supabase client. The audit's initial
    grep-based list flagged this as "missing server-only" without
    checking what the file actually is — a genuine false positive,
    caught before it could break anything.
  - `src/lib/validators/*.ts` (6 files) and `src/lib/ai/schemas/*.ts`
    (4 files) — pure Zod schemas. Confirmed at least one
    (`email-composer.ts`) is already imported for a real runtime value
    (`EMAIL_TYPES`, not just a type) by a Client Component
    (`email-composer.tsx`) — adding `server-only` would have broken the
    production build. Treated all 10 files consistently as
    client-compatible shared validation contracts, matching the audit's
    own "do not add to shared types" instruction.

  Full reasoning for both categories recorded in
  `docs/Development-Guide.md`'s new "server-only Guard Policy" section,
  so a future contributor adding a new `src/lib/` file has a clear rule
  to apply rather than re-deriving it from scratch.

### Verification
  `tsc --noEmit`, `npm run lint`, `npm run build` all clean before and
  after every change in this entry — zero regressions, identical route
  sizes in the production build output.

No architectural drift introduced. No recommendation from the audit was
skipped for this delivery except Recommendations 3-5 (Vitest coverage,
soft-delete documentation, missing org_id columns), which were
explicitly out of scope for this instruction (only Recommendations 1
and 2 were approved for implementation) — tracked as still-open
follow-ups, not forgotten.
Spec version at time of decision: v1.2.0

## DL-019 — Module 9 Pre-Implementation Review (6 reviews) + Coaching Dimension Discrepancy
Date: 2026-07-20

### 1. Dependency Impact Assessment
  Baseline clean (`tsc`/`lint`/`build`), no drift since DL-018. No new
  runtime dependencies required — SVG charts are hand-built (no charting
  library), all data access reuses existing `@supabase/ssr` patterns.

### 2. Technical Debt Review
  Same open items from DL-008/010/012/015/017 carried forward unchanged.
  Nothing in Module 9's scope touches any of them.

### 3. Coaching Architecture Review — a real discrepancy found, NOT resolved by redesign

  **The Module 9 instruction's scorecard dimension list does not match
  the already-shipped, frozen coaching AI agent.** The instruction lists
  12 dimensions (Energy, Confidence, Rapport, Listening, Discovery,
  Question Quality, Objection Handling, Value Communication, Closing,
  Professionalism, Call Structure, Follow-up Quality). The actual
  `coaching@1.0.0` prompt (`src/lib/ai/prompts/coaching.ts`) and its Zod
  schema (`src/lib/ai/schemas/coaching.ts`) — registered in the AI Core,
  called from Universal Processing Stage 3c, writing to the
  `coaching_dimension` Postgres enum (migration 00008) — score exactly
  9 dimensions: energy, confidence, listening, discovery, rapport,
  **empathy**, questions, closing, professionalism. Four dimensions the
  instruction asks for (Objection Handling, Value Communication, Call
  Structure, Follow-up Quality) are not scored by any existing data;
  "empathy" is scored but not in the instruction's list; "questions" and
  "Question Quality" are almost certainly the same dimension under a
  cosmetic label difference.

  **Decision: build Module 9 entirely against the real, already-shipped
  9-dimension data.** This instruction explicitly says "Do NOT modify
  the AI Core," "Do NOT modify the Universal Processing pipeline," and
  "reuse executeAgent()... never duplicate AI logic." Changing the
  `coaching_dimension` enum, the `coaching@1.0.0` prompt, or its Zod
  schema to add four new dimensions would violate all three constraints
  at once — it would touch the AI Core's prompt registry, the pipeline's
  Stage 3c call site, and a live database enum with historical data
  already keyed to the current 9 values. This is exactly the class of
  "architectural drift" this instruction says to stop and explain rather
  than implement.

  Module 9's scorecard therefore displays the real 9 tracked dimensions
  (using their actual database labels), not the instruction's literal
  12. This is recorded here as a genuine spec/reality gap, not silently
  smoothed over. **Recommended follow-up** (not implemented — would need
  its own approval as a breaking change per this project's own
  discipline): a `coaching@2.0.0` prompt version adding the four missing
  dimensions and an additive migration extending `coaching_dimension`
  — enums support `ALTER TYPE ... ADD VALUE`, so this would be additive,
  not destructive, whenever it's prioritized.

  **Pattern detection is deterministic, not a new AI call.** The
  instruction's pattern list ("speaking too much," "missing discovery
  questions," "weak openings," "repeated objections," etc.) is framed as
  evidence-based ("never invent patterns, only report patterns supported
  by accumulated evidence"). A registered-but-unbuilt prompt already
  exists for a *different*, more sophisticated job — `pattern-intelligence@1.0.0`
  (Module 6's placeholder, `docs/AI-Agents.md` Agent 7: "batch pattern
  extraction... looks for patterns ACROSS calls," intended as its own
  future module). Reusing that placeholder for Module 9's coaching-
  pattern detection would conflate two different responsibilities under
  one prompt ID — a Single Responsibility violation the CTO audit
  (DL-018's own predecessor review) explicitly checks for. Threshold/
  frequency analysis over already-AI-scored `coaching_scores`/
  `coaching_summaries` history (e.g., "discovery score below 6 in 4 of
  the last 5 calls") is a correctness problem solvable deterministically
  — no new AI call adds value and one would only add cost, latency, and
  a second source of truth for what "the data already shows." Module 9's
  pattern detection is implemented as pure statistical analysis in
  application code, reserving `pattern-intelligence@1.0.0` for its
  originally-scoped future module untouched.

### 4. Performance Review
  Existing indexes (`idx_coaching_scores_user`, `idx_coaching_summaries_user`,
  `idx_interactions_occurred` on `(user_id, occurred_at DESC)`, plus the
  unique-constraint-backed indexes on both tables' `interaction_id`)
  are sufficient for Module 9's read patterns at Phase 1 scale — no new
  indexes needed. Aggregation (weekly/monthly progress, trend
  calculation) computed via a query + application-code aggregation,
  matching the precedent Module 8's `getEmailAnalytics()` already
  established, not a new RPC function — proportionate to current data
  volume, consistent with an existing pattern rather than inventing a
  new one (avoids duplicated responsibilities).
  Charts: hand-built SVG per the instruction's own "avoid heavy
  visualization libraries unless clearly justified" — no charting
  library dependency added. Server Components by default; the only
  Client Components are the interactive filter/search controls and the
  goal-tracking form, matching the project's established pattern since
  Module 3.

### 5. Security Review
  All new Server Actions re-derive session from cookies, scope every
  query by `user_id`, rely on RLS as the enforcement boundary (same
  discipline as every module since Module 3). AI internals (system
  prompts, raw model output, `ai_requests` audit rows) are never exposed
  to the client — the UI reads only `coaching_scores`/
  `coaching_summaries`' already-validated, already-written columns, the
  same boundary Module 7's results UI already established.

### 6. Database Impact Review
  **One new table required**: `coaching_goals` (user-set improvement
  targets — dimension or overall, target score, target date, status).
  This is genuinely new user-facing state with no AI/pipeline
  involvement at all — a user setting a goal doesn't touch
  `executeAgent()`, the coaching prompt, or any existing table.
  Everything else Module 9 needs (trends, patterns, strength/weakness
  analysis, weekly/monthly progress) is computed at read time from
  `coaching_scores`/`coaching_summaries`/`interactions` — no additional
  persisted tables for derived data, avoiding a second source of truth
  that could drift from the AI-written originals.

No architectural flaw requiring a stop beyond the Section 3 finding
above, which is resolved by building against reality rather than by
redesigning frozen, shipped AI infrastructure. Proceeding.
Spec version at time of decision: v1.2.0

## DL-020 — Module 9 Implementation Findings
Date: 2026-07-20
Decision: Recorded during implementation, per this project's standing
  practice of documenting real findings as they're caught, not only
  planned ahead of time.

1. **A real bug caught mid-build, not after**: the first draft of
   `fetchReports()` (the core data-loading function every coaching
   Server Action depends on) used embedded Supabase selects
   (`coaching_summaries.select("*, interactions(...)")`). This directly
   violated the established, documented practice from DL-014
   (`match-company.ts`) of avoiding embedded selects because
   `database.ts`'s hand-generated types carry empty `Relationships: []`.
   Confirmed the actual failure mode with a throwaway probe file rather
   than assuming: the embedded relation resolved to
   `SelectQueryError<"could not find the relation between
   coaching_summaries and interactions">` at the type level. The
   `Array.isArray(...)` narrowing in the first draft happened to compile
   because `SelectQueryError` permits arbitrary property access as its
   error-communication mechanism — meaning the code would have
   typechecked clean while carrying a real semantic gap between what
   TypeScript claimed the data looked like and what Supabase's error
   type actually represented. Rewrote `fetchReports()`,
   `getCoachingHistory()`'s filtering, and `getCoachingDetail()`'s
   previous-call lookup — three separate query sites — to use separate,
   fully-typed queries composed in application code, matching the
   established pattern exactly. Re-verified live against seeded
   realistic data (a two-call history for one company): company/contact
   names resolved correctly, and the previous-call lookup correctly
   identified call 1 as the predecessor to call 2.

2. **Live-verified at scale**: 50 coached calls (450 individual
   dimension score rows) seeded and queried — pagination, dimension+
   score-range filtering, and full-history aggregation (trend/pattern
   computation's data source) all completed in single-digit
   milliseconds using only the indexes Module 2 already shipped. No new
   indexes were needed, confirming DL-019's Performance Review
   assumption rather than just asserting it.

3. **Live-verified empty state and permission enforcement**: a second
   user with zero coaching history correctly sees zero rows across
   `coaching_summaries`/`coaching_scores`/`coaching_goals` (not an
   error, a clean empty result) — the dashboard page's empty state
   handles this directly. A direct attempt to insert a `coaching_goals`
   row under another user's `user_id` was correctly rejected by RLS at
   the database level, not merely by application-code trust.

4. **Trend/pattern logic live-tested against realistic multi-call
   data** before being wired into any Server Action: a 6-call synthetic
   history with a deliberately-designed recurring weakness (a
   consistently low "questions" score) and an improving overall trend
   correctly produced exactly those findings — the pattern detector
   found the designed-in weakness pattern and no others; the trend
   calculator correctly reported "improving." The insufficient-data
   edge case (fewer than `MIN_SAMPLE_SIZE` calls) was confirmed to
   report zero patterns, not a guessed one.

No regressions: full `tsc`/`lint`/`build` clean, 22 routes (3 new),
`types:check-drift` clean after the `coaching_goals` migration.
Spec version at time of decision: v1.2.0

## DL-021 — Module 10 Pre-Implementation Review (6 reviews)
Date: 2026-07-20

### 1. Dependency Impact Assessment
  Baseline clean (`tsc`/`lint`/`build`), no drift since DL-020. No new
  dependencies required.

### 2. Technical Debt Review
  Same open items carried forward unchanged (DL-008/010/012/015/017).
  Nothing in Module 10's scope touches any of them.

### 3. Relationship Architecture Review — what already exists vs. what's genuinely missing

  Before designing anything, inventoried what Module 7's pipeline
  already captures, since Module 10's stated purpose ("the long-term
  memory of Vanessa") overlaps heavily with data already being written:

  **Already exists, Module 10 should read rather than duplicate**:
  - `interactions` (Module 2) already IS an append-only event log —
    every call/email/etc. is its own permanent row with `ai_pain_points`,
    `ai_buying_signals`, `ai_objections`, `ai_promises_made`,
    `ai_promises_received`, `ai_key_quotes` (all jsonb arrays),
    `ai_summary`, `ai_crm_notes`, `ai_sentiment`, `ai_interest_level`,
    plus full-text search (`fts` generated column, already indexed).
    This is most of "Interaction Timeline," "Buying Signal History,"
    "Objection History," and "Communication Summary" — already there,
    never overwritten, since Module 7 shipped.
  - `relationship_score_history` (Module 7, DL-014) already covers
    "Relationship Score Timeline" and most of "Relationship Health"
    (trust_level, responsiveness, buying_intent,
    decision_maker_confidence, communication_frequency) — a history
    table, append-only by design, exactly matching "never overwrite
    history."
  - `action_items` (Module 2) already covers most of "Follow-up
    Timeline" (due_date, status, action_type).
  - `coaching_scores`/`coaching_summaries` (Module 2, surfaced in
    Module 9) already cover "Coaching completed" for the timeline.

  **Genuinely missing — two real gaps, both requiring additive schema**:

  1. **Promises/commitments have no individual identity or status.**
     `ai_promises_made`/`ai_promises_received` are plain text arrays on
     each interaction — there's no way to mark one "fulfilled" or query
     "what's still outstanding" without parsing free text. Module 10's
     "Promise Tracking / Commitment Tracking... Outstanding promises" is
     a real, new requirement a pure read-layer over existing data cannot
     satisfy. **New table required**: `promises` — one row per promise,
     with `status` (outstanding/fulfilled/broken/cancelled), populated
     from the same AI-returned arrays Stage 5 of the Universal
     Processor already writes to the interaction row.

  2. **Company/contact fact changes are silently overwritten, not
     preserved.** DL-001's approval gate (`approveCompanyUpdates`/
     `approveContactUpdates`, Module 7) applies an approved proposal by
     directly `UPDATE`-ing the company/contact row — the prior value of
     `fleet_size`, `currently_hiring`, a contact's `role`, etc. is gone
     the moment a newer fact is approved. This directly contradicts
     Module 10's central, repeated instruction ("Never overwrite
     history. Always append.") for exactly the category of fact this
     module names explicitly: "Fleet changes, Hiring changes, Decision
     maker changes." **New table required**: `fact_change_log` — one
     row per changed field, capturing old/new value and the source
     interaction, written immediately before the existing `UPDATE`
     already performs.

  **Decision on touching Module 7's approve actions**: this is the one
  place Module 10 needs to modify already-delivered code
  (`approveCompanyUpdates`/`approveContactUpdates` in
  `src/actions/process.ts`). This is deliberately minimal and additive
  — a `SELECT` of current values immediately before the existing
  `UPDATE`, diffed against the incoming values, writing history rows for
  whatever actually changed. No change to: which fields are
  whitelisted, how a proposal is validated, the approval semantics
  (still requires explicit user action), or the AI Core/prompt/pipeline
  stages. This is the same category of change as DL-016's
  `relationship_score_history` hook into Stage 3b — extending a write
  path to also preserve history, not redesigning what it does.

  **Decision maker history**: no new concept needed beyond
  `fact_change_log` — a contact's `role` changing to/from
  owner-equivalent values, or `ai_contact_updates.role` proposals being
  approved, already flows through the same fact-change hook above.
  "Decision Maker History" in the UI is a filtered view of
  `fact_change_log` (`field_name IN ('role', 'title')`), not a separate
  table.

### 4. Performance Review
  All new read paths (timeline, search, insights) use existing indexes
  (`idx_interactions_occurred`, `idx_interactions_fts`,
  `idx_relationship_history_company/contact`) plus indexes on the two
  new tables below. Insights ("frequently delayed follow-ups," "most
  common objections," etc.) are computed via query + application-code
  aggregation, matching the established precedent from Modules 8/9's
  analytics — not a new RPC function, proportionate to Phase 1 data
  volume.

### 5. Security Review
  Same discipline as every module since Module 3: every Server Action
  re-derives session, scopes every query by `user_id`, relies on RLS as
  the enforcement boundary. `fact_change_log` and `promises` are
  designed as append-only from the application's perspective — no
  Server Action in this module issues an `UPDATE` or `DELETE` against
  `fact_change_log` (protecting historical records, per this module's
  explicit "never allow silent history modification" instruction);
  `promises` allows only a `status` transition (an explicit user action
  marking a promise fulfilled/broken), never a rewrite of the promise
  text or its origin.

### 6. Database Impact Review
  Two new tables (`promises`, `fact_change_log`), both additive, both
  RLS-enabled and forced, both indexed for the query patterns this
  module needs. One additive modification to two existing Server
  Actions (adding a history-write step before their existing update),
  not a schema change to any existing table, not a change to the AI
  Core or pipeline stages.

No architectural flaw found requiring a stop. The two genuine gaps
above are resolved by additive extension, consistent with every prior
module's discipline (DL-014, DL-016) — never by redesigning approved,
shipped architecture. Proceeding.
Spec version at time of decision: v1.2.0

## DL-022 — Module 10 Implementation Findings
Date: 2026-07-20
Decision: Recorded during implementation, per standing practice.

1. **A real bug caught immediately**: `src/types/memory.ts`'s first
   draft declared `export type Promise = ...` for the new `promises`
   table row type. This directly shadows JavaScript's built-in
   `Promise<T>` — any file importing it into scope would have every
   async function's return type silently resolve against the wrong
   type. Caught before it left the file; renamed to `PromiseRecord`
   throughout.

2. **A real, pre-existing gap found and closed, not introduced by this
   module**: `CompanyTimeline` and `ContactTimeline` (Module 3/4) had
   been permanent "No conversations yet" empty-state stubs since they
   were written — each one's own code comment said "Module 7 populates
   this table," but nothing ever went back to wire them to real data
   once Module 7 shipped `interactions`. The company and contact
   profile pages were showing a stale, honest-looking-but-wrong empty
   state for modules' worth of real interaction history. Fixed by
   wiring both profile pages to Module 10's real `RelationshipTimeline`
   component (via `getRelationshipTimeline`/new `getContactTimeline`),
   and removed both now-fully-orphaned stub files — confirmed zero
   remaining importers before deletion, not assumed.

3. **Avoided duplicating the timeline-merge logic** for the
   company-scoped and contact-scoped cases: refactored into one shared
   internal `buildTimeline()` taking a company-or-contact scope object,
   with `getRelationshipTimeline`/`getContactTimeline` as thin public
   wrappers. Live-verified both scoping paths return correct, matching
   results against the same real seeded interaction.

4. **Live-verified**: the fact-change-log hook added to
   `approveCompanyUpdates`/`approveContactUpdates` (Module 7) — ran the
   exact before/after sequence against real data (fleet_size 20→35,
   currently_hiring false→true) and confirmed the old values land in
   `fact_change_log` while the live company row shows the new values.
   Full-text search (`interactions.fts`, reused from Module 2) correctly
   matched relevant content and correctly excluded an unrelated query.
   Promise tracking end-to-end: seeded 3 promises, marked one fulfilled,
   confirmed only that one's status changed. RLS cross-tenant isolation
   and write-spoofing rejection confirmed on both new tables. Deterministic
   insights (`findMostCommonObjections`, `findLongestInactiveRelationships`)
   tested against realistic multi-company data, including a deliberate
   one-off objection that correctly failed the "common" threshold.

No regressions: full `tsc`/`lint`/`build` clean, 26 routes (3 new, 2
existing pages updated with zero size regression), `types:check-drift`
clean after the `promises`/`fact_change_log` migration.
Spec version at time of decision: v1.2.0

## DL-023 — Roadmap Reconciliation: Original Module 10 Deferred, Future Modules Renumbered
Date: 2026-07-21
Decision: Formally reconciled `vanessa-master-spec.md` Section 12 (the
  original module build order) against actual delivery history, per an
  explicit reconciliation instruction. No already-delivered module is
  renumbered — Modules 1–9 remain exactly as shipped. Two changes to
  the forward-looking plan only:

  1. **The original Module 10 ("Lead Research Agent & Pre-Call Brief")
     is marked ⏸ Deferred**, not deleted or rewritten — its original
     description text in Section 12 is preserved verbatim with a
     deferred annotation, since it was never abandoned, only delayed.
     It is now in active delivery as **Module 11 — Lead Intelligence &
     Pre-Call Brief** (this session), using the actual-sequence number
     rather than retroactively claiming the "10" slot, which Module 10
     — Relationship Intelligence & Memory Engine — already occupies in
     delivery history.

  2. **The original Modules 11 (Universal Search) and 12 (Dashboard &
     Sales Manager Agent) are renumbered to 12 and 13** in the
     forward-looking actual sequence — necessary since "11" is now
     Lead Intelligence & Pre-Call Brief in delivery history, and
     nothing has shipped under the original 11/12 numbers yet, so
     renumbering them carries no risk of contradicting completed work.

  A reconciliation table was added directly to Section 12 mapping every
  original module number to its actual delivery number/status, so a
  future reader isn't left reconciling two different numbering schemes
  by hand.

Reason: Module 10 (Relationship Intelligence & Memory Engine) was
  delivered ahead of the originally-planned Module 10 because a
  meaningful Pre-Call Brief depends on real relationship memory — the
  Memory Engine module became the actual prerequisite the Master Spec's
  original Module 10 already implicitly needed but never stated as a
  formal dependency. Deferring the originally-planned module and
  building its prerequisite first was a sequencing decision already
  made in practice (DL-021/DL-022 document Module 10's actual content);
  this entry formalizes that decision in the roadmap document itself
  rather than leaving the divergence implicit.

Alternatives considered: retroactively renumber every already-delivered
  module to close the gap — rejected outright per this reconciliation's
  own explicit instruction ("do NOT renumber previous modules") and
  this project's standing practice of never rewriting history once
  delivered and verified. Leave Section 12 as originally written and
  let the divergence stay implicit — rejected; `docs/Architecture.md`
  already flagged this exact collision once (Module 10's delivery,
  DL-022) as a known gap, and letting it recur silently for Module 11
  as well would compound confusion rather than resolve it.

No completed implementation was touched by this entry — purely
documentation reconciliation, per the instruction's own scope.
Spec version at time of decision: v1.2.0 (Section 12 amended in place;
does not constitute a new spec version bump, since no vision, workflow,
or technology decision changed — only the build-order bookkeeping).

## DL-024 — Module 11 Pre-Implementation Review (6 reviews)
Date: 2026-07-21

### 1. Dependency Impact Assessment
  Baseline clean (`tsc`/`lint`/`build`), no drift since DL-023. No new
  dependencies required.

### 2. Technical Debt Review
  Same open items carried forward unchanged. Nothing in Module 11's
  scope touches any of them.

### 3. Lead Intelligence Architecture Review — this module was already fully designed, just never built

  Before writing anything, inventoried what already exists for exactly
  this module, since Module 6 (AI Core) registered both agents this
  module needs a full delivery cycle ago:
  - `lead-research@1.0.0` and `pre-call-brief@1.0.0` are already
    registered in the prompt registry (Module 6) with their exact
    inputs/outputs specified.
  - `companies.ai_research_data` (jsonb) and
    `companies.ai_last_researched_at` (timestamptz) already exist
    (Module 2, migration 00003) — the research caching mechanism is
    schema-ready, unused until now.
  - `companies.ai_opportunity_score`, `ai_recruitment_score`,
    `ai_buying_probability`, `ai_confidence`, `ai_next_action`,
    `ai_suggested_opener`, `ai_likely_objections` all already exist
    (Module 2) as AI-owned inference columns (Section 3's Facts vs AI
    separation — these update directly, same as `ai_relationship_score`
    already does, no approval gate needed).
  - `data_source` enum already has `'ai_research'`; `channel` enum
    already has `'note'` — together these mean Lead Research's proposed
    FACT changes (fleet_size, owner_name, etc.) can reuse
    `approveCompanyUpdates(interactionId)` **completely unchanged**: a
    research run creates a lightweight `interactions` row
    (`channel = 'note'`, `source = 'ai_research'`,
    `ai_company_updates` holding the proposal), and the existing,
    untouched DL-001 approval gate does the rest. Zero changes to
    Module 7's approve actions this time — unlike Module 10, this
    module needs no new hook at all.
  - `vanessa-master-spec.md`'s original `LeadResearchResult`/
    `PreCallBriefResult` interfaces (Section 5) were already fully
    specified — this module's Zod schemas are built to match them
    structurally, not invented fresh.
  - Module 10's Memory Engine (`getRelationshipDashboard`, `promises`,
    `fact_change_log`) is the exact "Relationship Memory" this
    instruction says to reuse for Pre-Call Brief's outstanding-promises/
    follow-ups/recent-changes inputs — consumed as a read dependency,
    not duplicated.

  **New deterministic scoring, not AI-generated**: "Lead Score,"
  "Urgency," and "Priority" (this delivery's scoring requirements) are
  NOT existing AI-owned columns and are NOT proposed as new AI calls —
  implemented as deterministic weighted combinations of already-scored
  signals (opportunity score, relationship score, days since last
  contact, outstanding promises/follow-ups, hiring signals), each with
  a printed breakdown of exactly which inputs produced the number
  ("never display unexplained numbers," applied to genuinely new
  metrics the same way Module 9/10 applied it to trend/pattern
  analysis). This keeps the AI Core reserved for genuinely probabilistic
  judgments and avoids a third source of "how good is this lead"
  alongside the two AI-generated scores that already exist.

  **Pre-Call Brief caching**: Module 6's own code comment already
  anticipated "5-minute TTL, short since context changes fast." Given
  Phase 1's low request frequency (once per call, not a hot path) and
  that a brief is most valuable maximally fresh right before a call,
  this delivery does NOT add a caching table — every brief request
  calls `executeAgent()` fresh. Documented as a deliberate simplicity
  choice (Development-Guide.md's "simplicity over speculative
  abstraction"), revisitable if usage patterns ever show this is a
  real hot path worth caching.

### 4. Performance Review
  Research caching via the already-existing `ai_last_researched_at`
  column — a "Research" button checks staleness (e.g. researched within
  the last 7 days) before re-calling the AI, avoiding redundant API
  calls without new schema. Lead/urgency/priority scoring is pure
  computation over already-fetched data, no new queries beyond what the
  dashboard already needs. Search reuses `companies.fts` (Module 2,
  already indexes name/owner/city/state/notes/ai_summary) plus the
  existing `idx_companies_dot` index for DOT lookups.

### 5. Security Review
  Same discipline as every module since Module 3. Research results are
  Zod-validated before any write, matching the Universal Processing
  Contract's own "never trust AI output" rule — a malformed research
  response is rejected, not silently accepted. `researchCompany`
  re-derives session and verifies company ownership before any AI call
  or write.

### 6. Database Impact Review
  **No new tables required.** Every piece of schema this module needs
  already exists from Module 2 (`ai_research_data`,
  `ai_last_researched_at`, the five AI-owned scoring columns) — the gap
  was never the database, it was that nothing had been built to
  populate these columns yet. This is the first module since Module 6
  to require zero migration.

No architectural flaw found. This module is unusually low-risk
architecturally: it completes infrastructure Module 2 and Module 6
already anticipated precisely, rather than introducing anything new to
reconcile. Proceeding.
Spec version at time of decision: v1.2.0

## DL-025 — Module 11 Implementation Findings
Date: 2026-07-21
Decision: Recorded during implementation, per standing practice.

1. **A genuine, non-obvious TypeScript issue found and fixed, without
   touching the frozen AI Core**: `ExecuteAgentParams<T>`'s
   `outputSchema: ZodType<T>` (Module 6) infers `.default()` fields as
   optional rather than required-with-default when `T` is inferred from
   a schema value — confirmed empirically with a throwaway probe file,
   not assumed from the error message alone. Both `leadResearchResultSchema`
   and `preCallBriefResultSchema` have several `.default()` fields
   (`confidence`, `hiring_signals`, `decision_makers`, etc.), which
   collided with this. Explicitly specifying the generic type parameter
   at the call site made it *worse* (revealed a stricter Input/Output
   constraint mismatch), so the actual fix is different: re-parse
   `result.data` through the same schema after the null check. The data
   already passed validation at runtime inside `executeAgent` — this
   only sharpens the TYPE to match the schema's true output shape,
   adds negligible runtime cost, and requires zero changes to
   `src/lib/ai/agent.ts`. Documented in-code at both call sites so a
   future contributor hitting the same error doesn't have to
   re-diagnose it.

2. **A documented-but-unimplemented behavior caught by the lint rule
   the last audit added**: `RESEARCH_STALENESS_DAYS` was declared and
   explained in DL-024's Performance Review ("a Research button checks
   staleness... before re-calling the AI") but never actually wired
   into `researchCompany()` — a real gap between what was promised and
   what shipped, caught by `@typescript-eslint/no-unused-vars` (added
   in DL-018) rather than manual review. Fixed by implementing the
   actual staleness check: `researchCompany()` now returns cached
   `ai_research_data` (re-validated through the schema, not blindly
   trusted) when research is fresher than 7 days, with an explicit
   `forceRefresh` override — live-verified the freshness calculation
   against real data.

3. **Live-verified the core architectural claim of this module**: that
   Lead Research's proposed fact changes reuse
   `approveCompanyUpdates()` with *zero* code changes to Module 7. Ran
   the exact sequence live — created a `note`-channel,
   `ai_research`-sourced interaction carrying a `fleet_size`/
   `owner_name` proposal, then applied it using the literal, unmodified
   whitelist-and-apply logic `approveCompanyUpdates` already contains —
   confirmed the fact updated correctly (`fleet_size` 20 → 40) while
   the AI-owned columns (`ai_opportunity_score`, `ai_confidence`,
   written directly, no approval gate) were already live from the
   research step. This is not an assumption the reuse would work — it's
   a proven fact.

4. **Zero new migrations** — confirmed live via a full 21-migration
   clean-room run, unchanged from Module 10. This is the first module
   since Module 6 to require no schema change at all, exactly as
   DL-024 predicted: the database was already fully provisioned for
   this module's needs back in Module 2.

5. **Deterministic scoring (Lead Score, Urgency, Priority) live-tested**
   against three realistic scenarios (a hot lead gone quiet with
   outstanding promises, a cold unresearched company, a warm but
   not-yet-urgent relationship) — correct relative ordering in all
   three, no crashes on null inputs (unresearched companies correctly
   default to neutral scores rather than erroring).

No regressions: full `tsc`/`lint`/`build` clean, 28 routes (2 new),
`types:check-drift` clean (no migration, so no drift possible by
construction — verified anyway, not assumed).
Spec version at time of decision: v1.2.0

## DL-026 — Module 12 Pre-Implementation Review (6 reviews)
Date: 2026-07-21

### 1. Dependency Impact Assessment
  Baseline clean (`tsc`/`lint`/`build`), no drift since DL-025. No new
  dependencies required — the command palette is hand-built (a
  keyboard-driven modal + fuzzy filter over already-fetched data), not
  a third-party library, consistent with this project's "avoid heavy
  dependencies unless clearly justified" discipline (same reasoning as
  Module 9's hand-built SVG charts).

### 2. Technical Debt Review
  Same open items carried forward unchanged. One item finally
  addressed by this module, not new debt: `universal_search()` (Module
  2, migration 00013) has been **dead, unused infrastructure since it
  was written** — the company/contact list pages use plain `ilike`
  instead (Module 3's DL, "Module 11 will replace this"). This module
  is that replacement, finally activating infrastructure that's been
  sitting idle for 9 modules.

### 3. Search Architecture Review — what's already searchable vs. what's genuinely new

  **Already covered by the existing `universal_search()` RPC**:
  companies, contacts, interactions (all three already have generated
  `fts` tsvector columns + GIN indexes from Module 2).

  **Already searchable indirectly, no new branch needed**: "Lead
  Research" — `researchCompany()` (Module 11) already writes its
  `research_summary` into `companies.ai_summary`, which the existing
  company branch already searches. No duplicate search path needed.

  **Genuinely new — three tables get real generated `fts` columns +
  GIN indexes** (additive migration, not touching any existing
  table's meaning): `promises.text`, `action_items` (title +
  description), `coaching_summaries.specific_coaching`. These are the
  three explicitly named in this module's requirements
  ("Promises... Follow-ups... Coaching Reports") with enough query
  volume to justify real indexing rather than an unindexed scan.

  **Two more tables get simple `ILIKE` matching, not full fts**:
  `emails` (subject only — body is HTML, not clean to full-text index
  without stripping markup first, and subject-line matching covers the
  common "find that email" case) and `fact_change_log` (field_name/
  old_value/new_value — low query volume, small table, an unindexed
  `ILIKE` scan is proportionate at Phase 1 scale).

  **Not independently searchable, by design — not an oversight**:
  - "Pre-Call Briefs" are deliberately ephemeral (DL-024's decision —
    never cached, never persisted) — there is nothing to search. The
    underlying data they draw from (interactions, promises,
    relationship memory) already is searchable, achieving the same
    practical outcome without a redundant search path.
  - "AI Insights" (Module 10's deterministic patterns) are computed on
    demand from `coaching_scores`/`coaching_summaries` history, not
    stored rows — Universal Search surfaces the underlying evidence
    (objections, coaching notes), not the ephemeral insight
    computation itself.
  - "Relationship Memory" and "Timeline Events" (Module 10) are
    already-existing read layers *over* interactions/promises/
    fact_change_log/relationship_score_history — searching those
    underlying tables (which this module does add) is searching
    relationship memory; a separate "relationship memory index" would
    be a second, competing source of truth for exactly what the
    underlying tables already represent.

  **`universal_search()` RPC is extended (`CREATE OR REPLACE
  FUNCTION`), not replaced or duplicated** — the existing three
  UNION ALL branches (companies/contacts/interactions) are kept
  verbatim; five new branches are added for promises/action_items/
  coaching_summaries/emails/fact_change_log. This is the same
  "extend, don't duplicate" discipline as every prior module's
  additive migration.

  **Command Palette actions reuse existing Server Actions** — "Open
  Company," "Process Transcript," "Compose Email," "Generate Pre-Call
  Brief," etc. are navigation shortcuts to already-built pages/flows
  (`/companies/[id]`, `/process`, `/emails/compose`,
  `/leads/[companyId]`), not new business logic. The palette is a
  navigation and quick-search UI layer, not a new action-execution
  system.

### 4. Performance Review
  New GIN indexes on the three fts-upgraded tables (`promises`,
  `action_items`, `coaching_summaries`) keep the extended
  `universal_search()` RPC fast at scale, matching the pattern already
  proven for companies/contacts/interactions. Command palette results
  are client-side filtered over a small, already-fetched "quick nav"
  dataset (recent companies/contacts) for instant local actions, and
  server-queried (debounced) for full-text search — avoiding a network
  round trip on every keystroke for the common "jump to a company I
  just had open" case. **"Search should remain useful even when AI
  services are unavailable"**: enforced structurally — Universal
  Search never calls `executeAgent()` at all; it is pure Postgres
  full-text search over already-AI-scored data, with zero live AI
  dependency in its critical path.

### 5. Security Review
  `universal_search()`'s `search_user_id` parameter combined with
  `FORCE ROW LEVEL SECURITY` on every underlying table means even a
  hypothetical bug in the RPC's own `WHERE` clause can't leak
  cross-tenant rows — the same defense-in-depth already proven live
  for the RPC's original three branches (Module 2) extends
  automatically to the five new ones, verified again live for this
  module (Section 6 below). AI audit information (`ai_requests`,
  system prompts, raw model output) is never included in any search
  branch — search results only ever expose the same already-validated,
  user-facing columns every other module's UI already shows.

### 6. Database Impact Review
  One migration: three additive `fts` + GIN index columns
  (`promises`, `action_items`, `coaching_summaries`), one
  `CREATE OR REPLACE FUNCTION universal_search(...)` extending (not
  replacing) the existing three branches with five more, and two new
  tables (`saved_searches`, `search_history`) — both genuinely new
  user-facing state with no AI/pipeline involvement, same category as
  Module 10's `coaching_goals`.

No architectural flaw found. This module is primarily an activation of
already-designed-but-dormant infrastructure (`universal_search()`) plus
proportionate additive extension, not a new subsystem. Proceeding.
Spec version at time of decision: v1.2.0

## DL-027 — Module 12/13 Scope Boundary Clarification
Date: 2026-07-21
Decision: This delivery's "Command Center Dashboard" (deterministic
  aggregation: today's priorities, upcoming follow-ups, outstanding
  promises, newest research, recent coaching, relationship alerts,
  recently processed calls, recent emails, quick actions) replaces the
  Module 1-era honest placeholder at `/dashboard`
  (`src/app/(app)/dashboard/page.tsx`, which explicitly said "the
  dashboard's real content... is Module 12" using original numbering).

  This is NOT the same scope as the original roadmap's Module 12
  ("Dashboard & Sales Manager Agent," reconciled to actual-sequence
  Module 13 per DL-023) — that module also included an AI-generated
  daily brief (the `daily-brief@1.0.0` prompt, already registered by
  Module 6; the `daily_briefs` table, already created by Module 2;
  both still unbuilt). This delivery's Command Center is deliberately
  **entirely deterministic** — it reuses already-computed data
  (promises, follow-ups, research timestamps, coaching scores,
  relationship alerts derived from Module 10's memory engine) with zero
  `executeAgent()` calls, matching this module's own "reuse existing
  deterministic data first... never fabricate" principle applied to a
  dashboard rather than to search.

  **Effect on the reconciled roadmap**: actual-sequence Module 13
  ("Dashboard & Sales Manager Agent") now has a narrower remaining
  scope than its original description — the dashboard *shell* and
  every deterministic section is delivered here, as part of Module 12.
  What remains for Module 13 is specifically the Sales Manager Agent's
  AI-generated daily brief (`daily_briefs` table population, a
  narrative morning-brief summary), layered onto the Command Center
  this module delivers, not built from scratch.

Reason: Building the Command Center as deterministic-only, and flagging
  the AI daily-brief piece as still-deferred rather than either
  silently building a new AI agent (out of this delivery's stated
  scope: "avoid unnecessary AI calls") or silently claiming the whole
  original Module 12 is now complete (it isn't — the Sales Manager
  Agent specifically remains unbuilt).

No completed implementation touched by this entry — a scope-boundary
clarification recorded before the Command Center is built, consistent
with DL-023's reconciliation discipline.
Spec version at time of decision: v1.2.0

## DL-028 — Module 12 Implementation Findings
Date: 2026-07-21
Decision: Recorded during implementation, per standing practice.

1. **The extended `universal_search()` RPC was live-tested across all
   8 result types against realistic seeded data**, not assumed correct
   from the SQL alone — company, contact, interaction, promise,
   follow-up, coaching, email, and fact-change branches all verified,
   including one genuinely correct *non-match*: a company whose notes
   mentioned "fleet" but not "expansion" correctly did not match a
   "fleet expansion" search, because `websearch_to_tsquery` requires
   both terms (AND semantics) — confirmed this was expected behavior,
   not a bug, before moving on.

2. **The exact `SelectQueryError` bug pattern from DL-014/DL-020 was
   caught again, this time in the Command Center aggregation** — a
   first draft embedded `action_items.select("...,
   companies(name)")`, which compiled clean (the
   `Array.isArray(item.companies) ? item.companies[0] :
   item.companies` narrowing pattern masks the error the same way it
   did in Module 9's original draft). Did not trust the clean compile;
   probed it directly and confirmed the same masked failure. Fixed
   with separate queries and a batch name-resolution map, consistent
   with every module since DL-014. This is now the third time this
   exact pattern has been caught (Module 9, Module 10, now Module
   12) — worth flagging as a recurring trap this codebase's own
   history should make easier to avoid, not harder: `database.ts`'s
   missing Relationships metadata (open since Module 2) remains the
   root cause, and every recurrence is a reminder that fixing it
   properly (regenerating with real Relationships data once Docker
   access exists) would eliminate an entire class of "compiles clean,
   silently wrong" bugs at the source, rather than requiring each
   module to independently rediscover and route around it.

3. **A nonsensical, always-true conditional caught before shipping**:
   the command palette's footer originally read
   `{SEARCH_RESULT_TYPE_LABELS.company ? "⌘K" : "Ctrl+K"}` — a
   leftover from an earlier draft that no longer made sense once the
   surrounding logic changed. Caught on review, simplified to static
   text, and the resulting unused imports (`SEARCH_RESULT_TYPE_LABELS`,
   `cn`) removed before they could trip the `no-unused-vars` rule.

4. **The header's search bar, correctly removed by DL-018's audit for
   linking to a page that didn't exist, was deliberately restored** —
   this time pointing at a real `/search` page. Not a re-introduction
   of the same bug; the previous removal was correct given the state
   at the time, and this restoration is correct given the state now.

5. **Deliberately did not add a third search entry point to the
   sidebar** — search is already reachable via the header bar and the
   global Cmd/Ctrl+K palette; a third redundant nav item would clutter
   rather than help. A conscious omission, not an oversight.

6. **Live-verified the two new tables' RLS** (`saved_searches`,
   `search_history`) — cross-tenant reads return zero rows, and a
   direct write-spoofing attempt (`INSERT` under another user's
   `user_id`) is rejected at the database level.

No regressions: full `tsc`/`lint`/`build` clean, 29 routes (2 new:
`/search`; `/dashboard` replaced, not added), `types:check-drift`
clean after the migration.
Spec version at time of decision: v1.2.0

## DL-029 — Final Phase: Project-Wide Inspection Findings + Sales Manager Agent Scope
Date: 2026-07-21
Decision: Recorded as part of the final production-hardening phase's
  Phase 1 (inspection) and before Phase 2 (completing the Sales Manager
  Agent — Module 13's remaining scope per DL-027).

### Phase 1 — Real, evidence-based findings, all fixed

1. **A significant, previously-undetected scoring bug across three
   call sites in two modules.** `{ count: "exact", head: true }`
   queries return their result in a `count` field with `data` always
   `null` — but three places (`getLeadIntelligenceDashboard`, the lead
   detail page, both Module 11; `getRelationshipDashboard`, Module 10)
   destructured `{ data: ... }` and called `.length` on it, silently
   producing 0 every time regardless of the real count. This means
   Lead Score/Urgency/Priority's promise/follow-up inputs, and the
   Relationship Dashboard's "Outstanding follow-ups" stat, have been
   silently wrong since their respective modules shipped. Found while
   investigating a performance concern in the same function, not by
   searching for it directly — fixed at all three sites, then
   live-verified against real seeded data with a script mirroring the
   exact corrected query semantics, confirming real counts are now
   returned instead of a silent zero.
2. **A genuine N+1 query pattern**, also in `getLeadIntelligenceDashboard`
   — up to 200 queries for a 50-company dashboard load (4 queries ×
   up to 50 companies via `Promise.all(.map(async...))`). Replaced with
   a single batched function (`computeScoresForCompanies`) firing
   exactly 4 queries total regardless of company count. Live-verified
   the batched approach produces identical, correctly-isolated
   per-company results to the old per-company approach (two companies
   with deliberately different promise/follow-up counts, confirmed no
   cross-contamination).
3. **Zero Next.js `loading.tsx`/`error.tsx`/`not-found.tsx` boundaries
   existed anywhere** — every page blocked fully server-side with no
   perceived-performance signal, no graceful error recovery, and a
   framework-default 404. Added all three at the `(app)` route group
   level.
4. **Dead code removed**: `StageCheckmark`, a component with zero
   callers anywhere (the file's own comment already explains why
   per-stage streaming status isn't shown — a genuine architectural
   limitation, not an oversight — so this speculative export served no
   purpose).
5. **An unused label map wired in**: `FACT_FIELD_LABELS` existed,
   fully built, zero callers — the relationship timeline was using a
   cruder inline `.replace(/_/g, " ")` transform instead. Now uses the
   proper map with a safe fallback.
6. **Six real accessibility gaps found and fixed**: icon-only buttons
   with no `aria-label` (saved-search delete, template favorite-toggle,
   user-menu trigger) — each confirmed by inspecting the actual button
   contents, not by pattern-matching alone (several other flagged
   candidates were confirmed false positives with visible text content
   and correctly left alone).
7. **Zero broken internal links/routes** — every static and
   dynamic-template-literal `href` in the codebase cross-checked
   against every actual page route; all resolve correctly.

### Phase 2 scope — Sales Manager Agent (Daily Brief)

Per DL-027, this is Module 13's sole remaining scope — the Command
Center dashboard shell was already delivered in Module 12. The
`daily-brief@1.0.0` prompt (Module 6) and `daily_briefs` table (Module
2, `UNIQUE(user_id, brief_date)` — one brief per day, matching the
Master Spec's "manual trigger in Phase 1" design) have been sitting
fully provisioned, unused, since their respective modules shipped —
the same "already designed, never built" pattern DL-024 and DL-026
found for Lead Research and Universal Search.

**Reuse discipline**: the Daily Brief's prompt context is built from
data `getCommandCenterData()` (Module 12) and
`getLeadIntelligenceDashboard()` (Module 11) already compute — not
fresh queries duplicating that logic. `executeAgent()` is the only AI
call; no new AI infrastructure.
Spec version at time of decision: v1.2.0

## DL-030 — v1.0 Final Engineering Review Findings
Date: 2026-07-21
Decision: Recorded during the CTO-level v1.0 sign-off review that
  followed DL-029's hardening phase. Two substantive findings, both
  fixed and verified; one infrastructure gap closed.

1. **🟠 XSS via AI-generated email HTML — fixed.**
   `email-composer.tsx` rendered AI-generated email bodies with
   `dangerouslySetInnerHTML`. The body originates from `executeAgent()`
   output whose upstream context includes user-pasted call transcripts
   — an untrusted source. A transcript containing a prompt-injection
   payload could induce the model to emit `<script>`/`<img onerror>`
   markup, which would then execute in the composer preview
   (injection → XSS chain). Fix: the preview now renders inside a
   sandboxed iframe (`sandbox=""` — no `allow-scripts`, no
   same-origin) via `srcDoc`, preserving the HTML preview UX with
   zero new dependencies. Verified: `grep` confirms zero remaining
   `dangerouslySetInnerHTML` in the codebase; tsc/lint clean.

2. **Automated test suite established (Phase 9).** The project's
   most-flagged limitation — zero automated tests across 12 modules —
   is closed for the deterministic layer: Vitest configured
   (`vitest.config.ts`, `npm test`), 39 behavior-based tests across 6
   files covering the priority list's pure-function targets:
   - `scoring.test.ts` (9) — Lead Score 60/40 weighting, urgency caps,
     priority combination, hiring-signal matching; includes an explicit
     regression test for the count-destructuring bug class (DL-029 #1).
   - `insights.test.ts` (8) — Relationship Memory aggregation: staleness
     math, engagement ranking, objection dedupe-within-call + the
     ≥2-occurrence bar, response-time averaging; "no fabricated values
     for missing history" locked in.
   - `patterns.test.ts` (6) — the "never invent patterns" contract:
     MIN_SAMPLE_SIZE floor, 60% frequency threshold both directions,
     10-call evidence window (old history cannot outvote current
     behavior), evidence counts present in every claim.
   - `schemas.test.ts` (5) — AI output validation as the DB barrier:
     defaults, negative-stat rejection, required-field rejection,
     9-dimension coaching completeness.
   - `variables.test.ts` (7) — template substitution incl. the
     "visibly wrong beats silently blank" sent-email guarantee.
   - `trends.test.ts` (4) — coaching trend math.
   Deliberately NOT tested here: Server Actions and the
   `universal_search()` RPC — those are covered by the established
   live-database verification pattern (real Postgres, real RLS, real
   seeded data), which exercises them more honestly than a mocked
   Supabase client would. This split (unit tests for pure logic, live
   DB verification for I/O) is the project's testing strategy, now
   documented in Testing.md.

3. **Security sweep otherwise clean** (evidence-based, not assumed):
   no secret env vars referenced in client components; Resend webhook
   svix signature verification confirmed; `server-only` imports
   enforced on AI/secret modules; CRON_SECRET auth on the cron route
   confirmed; RLS + write-spoofing rejection re-verified live this
   phase (DL-029 #6, daily_briefs/action_items re-run).

No architectural changes. No migrations. All quality gates re-run
clean after each fix.
Spec version at time of decision: v1.2.0

## DL-031 — AI Provider Migration: Anthropic → Google Gemini
Date: 2026-07-21
Decision: Replace the Anthropic SDK with Google's Gemini SDK as the
  model transport, targeting Gemini 2.5 Flash. Requested change; the
  architecture is otherwise untouched.

### Scope discipline
  The migration is confined to the transport layer, exactly as the
  frozen architecture intended: `src/lib/ai/claude.ts` was already the
  single file permitted to import a provider SDK (Module 6's rule,
  enforced by code review and `import "server-only"`). That boundary
  paid off — **not one Server Action, page, component, prompt builder,
  or business-logic module changed.** The exported surface
  (`ClaudeCallParams`, `ClaudeCallResult`, `callClaude`,
  `streamClaude`) is byte-for-byte identical in shape, so `agent.ts`
  and every caller above it were unaffected.

  Filenames and symbol names were deliberately NOT renamed
  (`claude.ts`, `callClaude`). Renaming would have touched `agent.ts`
  and `index.ts` for zero functional gain, violating "no other files
  need to change." The names are now historical; a one-line comment at
  the top of the file says so explicitly rather than leaving a future
  reader to guess.

### 🔴 Critical finding — a silent failure that every quality gate passed
  `ai_requests.provider` carries `CHECK (provider IN ('anthropic',
  'grok'))` from migration 00017. Post-migration, `agent.ts` writes
  `provider = 'google'` on every audit record — and
  `writeAuditRecord()` swallows insert failures by design
  ("best-effort — audit failure never blocks the agent result").

  The resulting failure mode was **silent, total, and invisible to
  every gate**: AI calls would continue succeeding and returning
  correct results to users, while every audit row was rejected and
  discarded — permanently emptying the cost, token, latency, retry,
  and error-status trail. `tsc`, ESLint, and `next build` all pass
  clean in that state; nothing surfaces anywhere.

  Verified empirically rather than reasoned about: the exact insert was
  run against a 22-migration clean-room DB and rejected with
  `chk_ai_requests_provider`. Fixed by migration
  `00023_ai_provider_google.sql`, then re-verified three ways —
  `google` accepted, historical `anthropic` still accepted (the audit
  trail is append-only; old rows must stay valid), and a junk provider
  (`openai`) still rejected, confirming the constraint still does its
  job rather than being loosened into uselessness.

  This is the single most important finding of the migration and the
  clearest possible illustration of why "npm run build succeeds" is
  not a completion criterion for a provider swap.

### Transport behaviour preserved, not approximated
  - **Retries**: same loop, same exponential backoff (1s → 8s cap,
    3 retries). `isNonRetryable()` was extended to match Gemini's
    gRPC-style status vocabulary (`UNAUTHENTICATED`,
    `PERMISSION_DENIED`, `INVALID_ARGUMENT`, `NOT_FOUND`, "API key not
    valid") alongside the original prose matching — deliberately NOT
    matching `RESOURCE_EXHAUSTED` (429) or `UNAVAILABLE` (503), which
    are precisely the transient cases retry exists for.
  - **Timeouts**: `SingleRequestOptions` supports `AbortSignal`, so the
    AbortController + `setTimeout` pattern survives unchanged; the
    SDK's own `timeout` is passed as belt-and-braces. `clearTimeout`
    moved into `finally` (the Anthropic version could leak the timer
    when a call threw).
  - **Token accounting**: `usageMetadata.promptTokenCount` →
    `promptTokens`, `candidatesTokenCount` → `completionTokens`.
  - **Safety blocks**: Gemini's `response.text()` *throws* when a
    candidate is blocked, where Anthropic returned no text block. A
    `safeText()` helper preserves the original contract — transport
    reports, the framework decides — so a block is still recorded as a
    `validation_error`, not misclassified as an `api_error`, and does
    not burn three retries on a deterministic outcome.
  - **`model` on the result**: Gemini doesn't echo the served model, so
    the requested model is returned. Documented inline; keeps the audit
    trail's `model` column populated.

### Collateral updates
  - `MODEL_COST_RATES`: added `gemini-2.5-flash` ($0.30/$2.50 per 1M,
    Google list price verified July 2026) and `gemini-2.5-flash-lite`.
    Legacy Claude rates **retained** so pre-migration `ai_requests`
    rows stay interpretable — same "never overwrite history" rule as
    `fact_change_log`.
  - `AIProvider` union: `"google"` added, `"anthropic"` retained for
    the same reason.
  - Prompt registry: all 9 registered prompts moved to
    `gemini-2.5-flash`.
  - `.env.example`, `docs/Deployment.md`, `docs/Development-Guide.md`,
    `docs/AI-Agents.md`, and the Master Spec's env block updated.
    `RELEASE-v0.7.0.md`, `RELEASE-v0.8.0.md`, and the Module 6
    CHANGELOG/DL entries were deliberately left untouched — they are
    historical records of what shipped at the time, and editing them
    would falsify the project's own history.

### Verification added
  12 wire-contract tests (`src/lib/ai/claude.test.ts`) that stub global
  `fetch` and assert the actual HTTP contract, because this is exactly
  the change a green compile cannot validate. They confirm: the system
  prompt lands in `systemInstruction` and **not** in the user turn (a
  silent regression there would make agent instructions
  indistinguishable from user input — a prompt-injection surface, not
  a formatting bug); `maxTokens`/`temperature` map onto
  `generationConfig`; token fields aren't crossed or dropped; a
  safety-blocked response returns empty text rather than throwing; a
  503 is retried; an invalid API key produces exactly **one** fetch
  call, not four; retries stop at `maxRetries`; and SSE streaming
  yields incremental chunks then final usage. `vitest.config.ts` gained
  a `server-only` alias so the transport is testable in Node.

### Known limitation, flagged not hidden
  `@google/generative-ai` is Google's **legacy** SDK — superseded by
  `@google/genai`, with the old package deprecated during 2025. It was
  installed because it was named explicitly in the request, and it
  works correctly today. A future move to `@google/genai` would again
  be confined to this one file. Recorded here so the choice is a known
  trade-off rather than an accident.

  > **Resolved by DL-032** (same day, before merge): migrated to
  > `@google/genai`. The prediction above held exactly — the move
  > touched only `src/lib/ai/claude.ts`. This paragraph is left intact
  > rather than rewritten, per the project's append-only record
  > discipline; see DL-032 for the current state.

All gates green: tsc, ESLint, `next build` (25 routes, unchanged
bundle — the SDK is server-only), 51/51 tests, 23/23 clean-room
migrations, zero schema drift.
Spec version at time of decision: v1.2.0

## DL-032 — Move to Google's Current Official SDK (@google/genai)
Date: 2026-07-21
Decision: Replace the deprecated `@google/generative-ai` with
  `@google/genai` (v2.12.0), Google's current official SDK. Resolves
  the known limitation flagged in DL-031, before merge. Model
  (`gemini-2.5-flash`), env var (`GEMINI_API_KEY`), migration 00023,
  and the exported transport API are all unchanged.

### Blast radius: one file, as predicted
  DL-031 predicted a future SDK move "would again be confined to this
  one file." It was: `src/lib/ai/claude.ts` is the only source file
  changed. No caller, no Server Action, no prompt, no schema, no
  migration, no test assertion was modified. This is the second
  provider-layer swap the Module 6 boundary has absorbed without
  touching business logic.

### Real API differences handled (verified against the installed
### type definitions, not assumed from familiarity)
  1. **`response.text` is a getter returning `string | undefined`, not
     a method.** The legacy SDK's `text()` *threw* on safety-blocked
     candidates, which required a `safeText()` try/catch guard. The new
     getter returns `undefined` instead, so the guard was deleted and
     replaced with `?? ""` — the same contract (transport reports
     empty text plus the finishReason; the framework classifies it as a
     validation_error) with less machinery. This was **verified by the
     existing safety-block test passing**, not assumed: had `.text`
     thrown, that test would have failed.
  2. **`generateContentStream` returns a single
     `AsyncGenerator<GenerateContentResponse>`**, where the legacy SDK
     returned `{ stream, response }` with a separate aggregated-response
     promise. There is no aggregated response to read usage from, so
     `streamClaude` now captures `usageMetadata`, `finishReason` and
     `blockReason` from whichever chunk carries them as it iterates,
     rather than reading them from a final object. Written to
     accumulate defensively (last-seen wins) rather than assume they
     arrive on a specific chunk.
  3. **Per-request `config` replaces the long-lived model handle.**
     `systemInstruction`, `temperature`, `maxOutputTokens`,
     `abortSignal` and `httpOptions.timeout` now all travel on one
     `config` object per call, so the `getModel()` helper was replaced
     by `buildConfig()`. Timeout/abort semantics are unchanged —
     `abortSignal` is first-class in the new config, so the
     AbortController + `setTimeout` + `clearTimeout` in `finally`
     pattern survives intact.

  Unchanged: retry loop and exponential backoff, `isNonRetryable()`
  classification, token-field mapping, the `model` field's provenance
  note, and the `provider = 'google'` audit value (so migration 00023
  remains exactly as required).

### The tests were the migration's safety net, and earned it
  All 12 wire-contract tests in `src/lib/ai/claude.test.ts` passed
  **unmodified** against the new SDK. That is not luck: they stub
  global `fetch` and assert the HTTP contract Gemini actually receives
  (endpoint, system prompt isolated in `systemInstruction` rather than
  the user turn, `generationConfig` mapping, token-field mapping,
  safety-block handling, retry vs non-retry classification, SSE
  streaming) rather than asserting against SDK objects. A test suite
  written against SDK internals would have needed rewriting here and
  would have proven nothing about the swap; this one independently
  confirmed the wire behaviour is identical across two different SDKs.

All gates green: tsc, ESLint, `next build` (25 routes, 102 kB shared —
unchanged, the SDK is server-only), 51/51 tests, 23/23 clean-room
migrations, zero schema drift.
Spec version at time of decision: v1.2.0
