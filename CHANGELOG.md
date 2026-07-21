# Changelog

All notable changes to Vanessa are recorded here, one entry per completed
module. This file records **how the system evolved**. For **what it's
supposed to be**, see `vanessa-master-spec.md`. For **why** a given
decision was made, see `docs/decision-log.md`.

---

## v1.1 — AI Provider Migration: Anthropic → Google Gemini
**Date:** 2026-07-21
**Spec version:** v1.2.0
**Scope:** AI transport layer only — no business logic, no
architectural change

### Changed
- **Transport swapped to Gemini 2.5 Flash.** `@anthropic-ai/sdk`
  removed; `@google/genai` (Google's current official SDK) added.
  `ANTHROPIC_API_KEY` →
  `GEMINI_API_KEY`.
- **Zero callers changed.** `src/lib/ai/claude.ts` was already the only
  file permitted to import a provider SDK (Module 6), so the migration
  stayed inside that boundary: the exported surface (`callClaude`,
  `streamClaude`, `ClaudeCallParams`, `ClaudeCallResult`) is unchanged,
  and no Server Action, page, component, or prompt builder was touched.
  Filenames/symbols intentionally not renamed — renaming would have
  modified files for no functional gain.
- All 9 registered prompts moved to `gemini-2.5-flash`.
- `MODEL_COST_RATES` gained Gemini rates ($0.30/$2.50 per 1M, list
  price verified July 2026); legacy Claude rates and the `"anthropic"`
  provider value **retained** so pre-migration `ai_requests` rows stay
  valid and interpretable.

### 🔴 Critical fix — silent audit-trail loss (DL-031)
`ai_requests.provider` had `CHECK (provider IN ('anthropic','grok'))`,
and `writeAuditRecord()` swallows insert failures by design. Writing
`provider = 'google'` would therefore have **silently discarded every
AI audit record** — cost, tokens, latency, retries, error status — with
AI calls still succeeding normally and `tsc`/ESLint/`next build` all
passing clean. Demonstrated empirically against a clean-room DB, then
fixed by migration `00023_ai_provider_google.sql` and re-verified:
`google` accepted, historical `anthropic` still accepted, junk
providers still rejected.

### Preserved
Retry loop and exponential backoff; timeout via `AbortSignal`
(`clearTimeout` moved to `finally`, fixing a timer leak on throw);
token accounting remapped to Gemini's `usageMetadata`; safety blocks
still surface as `validation_error` rather than `api_error`, and no
longer burn retries. Non-retryable classification extended to Gemini's
status vocabulary while deliberately still retrying 429/503.

### Added
- `supabase/migrations/00023_ai_provider_google.sql`
- `src/lib/ai/claude.test.ts` — 12 wire-contract tests stubbing global
  `fetch` to verify the actual HTTP contract (system prompt lands in
  `systemInstruction` and not the user turn; token fields not crossed;
  invalid API key produces exactly one request, not four; SSE streaming
  yields chunks then usage). Suite: 39 → 51 tests.

### SDK choice
Uses `@google/genai`, Google's current official SDK — **not** the
deprecated `@google/generative-ai`. The migration briefly ran on the
legacy package before moving (DL-032); the swap touched only
`src/lib/ai/claude.ts`, and all 12 wire-contract tests passed against
the new SDK unmodified, since they assert the HTTP contract rather
than SDK internals.

### Breaking changes
Deployments must set `GEMINI_API_KEY` and apply migration 00023.

---

## v1.0 — Final Production Release (Module 13 + Hardening + Final Review)
**Date:** 2026-07-21
**Spec version:** v1.2.0
**Built on:** frozen architecture — this release completes remaining
scope and hardens; it builds nothing new outside the plan

### Features Completed (Module 13's remaining scope, per DL-027)
- **Sales Manager Agent — Daily Brief**: `generateDailyBrief()` /
  `getTodaysBrief()` activate the `daily-brief@1.0.0` prompt (Module 6)
  and `daily_briefs` table (Module 2), both dormant since they shipped.
  Context is built from `getCommandCenterData()` + `getLeadIntelligenceDashboard()`
  — reused, not re-queried. Upsert on `(user_id, brief_date)`:
  regenerating replaces the day's brief (live-verified — one row, not
  duplicates). Manual trigger, per the Master Spec's Phase-1 design.
- **Action Center**: `updateActionItemStatus()` — the first UI path
  ever to transition `action_items.status`; Command Center follow-ups
  are now completable (live-verified pending→completed with
  `completed_at`).
- **Pipeline Summary**: deterministic per-stage company counts on the
  dashboard, linking into the companies list's real `leadStage` filter.

### Critical Fixes (DL-029)
- **🔴 Silent scoring bug, 3 sites, 2 modules**: `{ count: "exact",
  head: true }` results destructured as `{ data }` + `.length` —
  always `null`→0. Lead Score/Urgency/Priority's promise/follow-up
  inputs and the Relationship Dashboard's follow-up stat had been
  silently zero since Modules 10/11 shipped. Fixed at all three sites;
  live-verified real counts flow through.
- **🟠 N+1 on the Leads dashboard**: up to 200 queries per load
  (4 × 50 companies) → `computeScoresForCompanies()` batches to
  exactly 4 queries total; live-verified per-company isolation.
- **🟠 XSS via AI-generated email HTML** (DL-030): the composer
  preview rendered model output with `dangerouslySetInnerHTML`
  (prompt-injection→XSS chain via untrusted transcripts). Now a
  sandboxed iframe (`sandbox=""`, `srcDoc`) — zero remaining
  `dangerouslySetInnerHTML` in the codebase.

### Hardening
- Added the app-wide `loading.tsx` / `error.tsx` / `not-found.tsx`
  boundaries (none existed anywhere).
- Accessibility: aria-labels on every icon-only button (saved-search
  delete, template favorite, user menu, brief regenerate, follow-up
  complete); flagged candidates with visible text confirmed as false
  positives and left alone.
- Dead code removed (`StageCheckmark`); dormant `FACT_FIELD_LABELS`
  wired into the timeline; zero broken internal links verified
  route-by-route.

### Testing (DL-030)
- Vitest established (`npm test`): **39 behavior-based tests, 6
  files** — scoring, memory insights, coaching patterns/trends, email
  variables, AI output schemas. Strategy: unit tests for pure logic;
  live-database verification (real Postgres + RLS + seeded data) for
  Server Actions and RPCs.

### Files Created
`src/lib/ai/schemas/daily-brief.ts`, `src/lib/ai/prompts/daily-brief.ts`,
`src/actions/daily-brief.ts`,
`src/components/dashboard/{daily-brief-card,follow-up-item,pipeline-summary}.tsx`,
`src/app/(app)/{loading,error,not-found}.tsx`, `vitest.config.ts`,
6 × `*.test.ts`.

### Database Migrations
None — Module 13's scope was fully pre-provisioned (daily_briefs,
prompt registry). Still 22 migrations; clean-room + drift re-verified.

### Breaking Changes
None.

---

## Module 12 — Universal Search & Command Center
**Date:** 2026-07-21
**Spec version:** v1.2.0
**Built on:** frozen architecture; combines the originally-planned
Module 11 ("Universal Search") with a deterministic Command Center —
see DL-027 for the scope boundary against Module 13

### Features Added
- **Universal Search**: activated `universal_search()` (Module 2's
  dormant RPC, unused since it was written) — extended from 3 to 8
  result types (companies, contacts, interactions, promises,
  follow-ups, coaching, emails, fact changes).
- **Global Command Palette**: Cmd/Ctrl+K anywhere in the app — instant
  quick actions, debounced full-text search.
- **Saved Searches** and **Search History**.
- **Command Center Dashboard**: replaces the Module 1-era placeholder
  at `/dashboard` — today's priorities, upcoming follow-ups,
  outstanding promises, newest research, recent coaching, relationship
  alerts, recently processed calls, recent emails, quick-launch
  actions. Entirely deterministic — zero `executeAgent()` calls.

### Architecture Decisions (DL-026, DL-027, DL-028)
- **This module primarily activates dormant infrastructure.**
  `universal_search()` existed, unused, since Module 2. Extended via
  `CREATE OR REPLACE FUNCTION` — the original 3 branches kept verbatim,
  5 new branches added.
- **Scope boundary clarified, not silently absorbed**: this delivery's
  Command Center is deliberately deterministic; the original Module 12
  ("Dashboard & Sales Manager Agent," reconciled to Module 13) also
  included an AI-generated daily brief, which remains genuinely
  unbuilt — Module 13's scope is now specifically that AI piece.
- **Search never calls `executeAgent()`** — pure Postgres full-text
  search over already-scored data, so search and the dashboard stay
  useful even when AI services are unavailable.
- **The `SelectQueryError`-masked-by-`Array.isArray()` bug pattern
  (DL-014/DL-020) was caught a third time**, this time in the Command
  Center's `action_items` query. Did not trust a clean compile; probed
  it directly, confirmed the masked error, fixed with separate queries.
  Flagged as a recurring pattern worth fixing at the root
  (`database.ts`'s missing Relationships metadata) eventually.
- **The header's search bar, correctly removed by DL-018's audit for
  linking to a nonexistent page, is deliberately restored** — now
  pointing at a real page.

### Files Created
`src/lib/validators/search.ts`, `src/types/search.ts`,
`src/actions/search.ts`,
`src/components/search/{command-palette,search-page-client}.tsx`,
`src/app/(app)/search/page.tsx`,
`supabase/migrations/00022_universal_search_command_center.sql`,
`docs/module-12-delivery.md`.

### Files Modified
- `src/app/(app)/dashboard/page.tsx` — replaced the Module 1 placeholder
  with the real Command Center.
- `src/app/(app)/layout.tsx` — mounted the global `CommandPalette`.
- `src/components/layout/app-header.tsx` — restored the search bar,
  now pointing at a real page.
- `docs/Architecture.md`, `docs/Database.md`, `docs/API.md`,
  `docs/Testing.md` — Module 12 documented; Module 12/13 scope
  boundary reflected throughout.
- `docs/decision-log.md` — appended DL-026, DL-027, DL-028.

### Database Migrations
`00022_universal_search_command_center.sql` — additive: `fts`+GIN
indexes on 3 existing tables, extends `universal_search()` (not
replaced), 2 new tables. Applied and verified in a full 22-migration
clean-room run.

### Breaking Changes
None. The 3 original `universal_search()` branches are unchanged
verbatim.

### Security
RLS live-verified on both new tables including a write-spoofing
rejection test; cross-tenant search isolation confirmed even when
explicitly passing another user's ID as an RPC parameter.

### Known Limitations
- Email search matches subject only, not HTML body.
- `fact_change_log`/`emails` use `ILIKE`, not real `fts` — proportionate
  at current query volume.
- No automated Vitest coverage yet for search ranking/grouping —
  verified via live manual/realistic-data testing instead.
- The AI-generated Sales Manager Agent daily brief (Module 13's
  remaining scope) is not part of this delivery.
- `database.ts`'s missing Relationships metadata has now caused the
  same masked-type-error bug three times across three modules —
  flagged again, not yet fixed at the source.

---

## Roadmap Reconciliation
**Date:** 2026-07-21

Before Module 11, reconciled `vanessa-master-spec.md` Section 12 (the
original module build order) against actual delivery history. No
already-delivered module was renumbered. The original Module 10 ("Lead
Research Agent & Pre-Call Brief") is marked ⏸ Deferred, its historical
text preserved verbatim; it's now in active delivery as Module 11,
using the actual-sequence number rather than reclaiming "10," which
Relationship Intelligence & Memory Engine already occupies in delivery
history. The still-unbuilt original Modules 11 (Universal Search) and
12 (Dashboard & Sales Manager Agent) are renumbered to 12 and 13 in the
forward-looking plan, since nothing had shipped under those numbers.
Full mapping table added directly to Section 12. See `docs/decision-log.md`
DL-023.

---

## Module 11 — Lead Intelligence & Pre-Call Brief
**Date:** 2026-07-21
**Spec version:** v1.2.0
**Built on:** frozen architecture; this is the Master Spec's originally-
planned Module 10, delivered under its actual-sequence number

### Features Added
- **Lead Intelligence Dashboard**: every company ranked by a
  deterministic Priority score.
- **Lead Research**: AI-powered company enrichment (fleet, ownership,
  decision makers, hiring signals, opportunity score, suggested opener,
  likely objections), with 7-day result caching.
- **Pre-Call Brief**: "What should I know before calling this
  company?" — a synthesized briefing with explicit Facts / AI
  Interpretation / Recommendations sections, always generated fresh.
- **Deterministic Lead Score, Urgency, and Priority** — every score
  ships with its own explanation, never an unexplained number.
- **Search**: by company, DOT, phone, location, keyword, priority.

### Architecture Decisions (DL-024, DL-025)
- **This module needed almost nothing new.** Module 6 had already
  registered both agents (`lead-research@1.0.0`, `pre-call-brief@1.0.0`)
  with their exact I/O specified; Module 2's original schema already
  had every column this module writes to sitting unused.
- **Zero changes to Module 7.** Lead Research's proposed fact changes
  reuse `approveCompanyUpdates`/`approveContactUpdates` completely
  unmodified — a lightweight `note`-channel, `ai_research`-sourced
  interaction carries the proposal, exactly like a call-processing
  proposal would. Live-verified end-to-end, not assumed.
- **Zero new AI logic.** Both agents call the existing
  `executeAgent()`; Lead Score/Urgency/Priority are deterministic pure
  functions, not new AI calls.
- **A real, non-obvious TypeScript issue found and fixed without
  touching the frozen AI Core**: `ExecuteAgentParams<T>`'s
  `outputSchema: ZodType<T>` infers `.default()` fields as optional
  rather than required-with-default. Fixed by re-parsing already-
  validated data through the same schema — zero changes to
  `src/lib/ai/agent.ts`.
- **A documented-but-unimplemented gap caught by the audit's own lint
  rule**: a research-staleness constant was declared and explained in
  the pre-implementation review but never wired up — caught by
  `@typescript-eslint/no-unused-vars`, not manual review. Implemented
  properly and verified.
- **A duplication caught and fixed during self-review**: hiring-signal
  detection was implemented independently (and inconsistently) in both
  the dashboard action and the lead detail page. Extracted into one
  shared `countHiringSignals()` helper.

### Files Created
`src/lib/ai/schemas/{lead-research,pre-call-brief}.ts`,
`src/lib/ai/prompts/{lead-research,pre-call-brief}.ts`,
`src/lib/lead-intelligence/scoring.ts`,
`src/lib/validators/lead-intelligence.ts`,
`src/actions/lead-intelligence.ts`,
`src/components/lead-intelligence/{score-badge,pre-call-brief-card,
pre-call-brief-trigger,research-trigger,lead-list}.tsx`,
`src/app/(app)/leads/{page,[companyId]/page}.tsx`,
`docs/module-11-delivery.md`.

### Files Modified
- `src/components/layout/app-sidebar.tsx` — added Leads nav link.
- `src/app/(app)/companies/[id]/page.tsx` — added a "Lead intel" link
  alongside the existing "Relationship" link.
- `vanessa-master-spec.md` Section 12 — roadmap reconciliation (see
  above).
- `docs/Architecture.md`, `docs/API.md`, `docs/Database.md`,
  `README.md` — Module 11 documented; roadmap reconciliation reflected
  throughout.
- `docs/decision-log.md` — appended DL-023, DL-024, DL-025.

### Database Migrations
**None.** Confirmed live in a full 21-migration clean-room run,
unchanged from Module 10 — the first module since Module 6 to need
zero schema change.

### Breaking Changes
None. Module 7's approve actions are completely unmodified — verified
by running the real approval sequence end-to-end, not just by
inspection.

### Security
Same discipline as every module since Module 3 — RLS live-verified,
every action re-derives session and validates ownership. AI output
never trusted directly: research results are Zod-validated before any
write, and even the 7-day cache re-validates before returning cached
data rather than trusting it blindly.

### Known Limitations
- Pre-Call Brief is not cached — every request calls `executeAgent()`
  fresh, a deliberate simplicity choice given low request frequency.
- No automated Vitest coverage yet for `scoring.ts` — verified via live
  manual/realistic-scenario testing instead.
- Decision-maker enrichment is captured in `ai_research_data` but
  doesn't yet auto-create `contacts` rows — would need its own
  approval-gated flow.

---

## Module 10 — Relationship Intelligence & Memory Engine
**Date:** 2026-07-20
**Spec version:** v1.2.0
**Built on:** frozen architecture

### Features Added
- **Relationship Dashboard**: current score, trend, communication
  frequency, days since last contact, outstanding promises/follow-ups,
  recent buying signals/objections, decision makers, AI explanation.
- **Unified Relationship Timeline**: interactions, fact changes,
  relationship score changes, emails, and coaching completions merged
  into one chronological list — company-scoped and contact-scoped.
- **Promise/Commitment Tracking**: individual promises with status
  (outstanding/fulfilled/broken/cancelled), extracted from the same
  AI-returned data the pipeline already captures.
- **Fact Change History**: fleet/hiring/decision-maker/etc. changes are
  now preserved, not silently overwritten, when an AI-proposed update
  is approved.
- **Relationship Search**: full-text search over accumulated history,
  reusing Module 2's existing `interactions.fts` index.
- **5 Deterministic Insights**: frequently delayed follow-ups, most
  common objections, fastest responding companies, longest inactive
  relationships, most engaged companies — all pure statistical
  aggregation over accumulated evidence, zero AI calls.

### Architecture Decisions (DL-021, DL-022)
- **Most of "Vanessa's memory" already existed.** `interactions` was
  already an append-only event log; `relationship_score_history`
  already preserved score history. Two genuine gaps required new,
  additive schema: promises had no trackable status, and fact changes
  were silently overwritten — closed with two new tables (`promises`,
  `fact_change_log`) and small, additive hooks into Module 7's
  `approveCompanyUpdates`/`approveContactUpdates` and Stage 5 pipeline
  write — never changing which fields are approved, how, or any AI
  logic.
- **A real pre-existing gap found and closed**: `CompanyTimeline`/
  `ContactTimeline` (Modules 3/4) had been permanent empty-state
  placeholders since they were written, each commented "Module 7
  populates this" — but never actually wired once Module 7 shipped.
  Both company and contact profile pages now show real accumulated
  history; both stub components removed after confirming zero
  remaining importers.
- **A real bug caught immediately**: a type named `Promise` shadowed
  JavaScript's built-in `Promise<T>` — caught before it left the file,
  renamed to `PromiseRecord`.
- **A module-numbering collision, flagged not hidden**: the Master
  Spec's original roadmap already had a "Module 10" (Research +
  Pre-Call Brief, unbuilt). This delivery's own "Module 10" instruction
  named a different feature set — delivered as such, with the
  collision documented in `Architecture.md` rather than silently
  resolved.

### Files Created
`supabase/migrations/00021_memory_engine.sql`,
`src/types/memory.ts`, `src/lib/validators/memory.ts`,
`src/lib/memory/{insights,fact-change-log}.ts`,
`src/actions/memory.ts`,
`src/components/memory/{promise-list,relationship-timeline,
relationship-dashboard,memory-insights,relationship-search}.tsx`,
`src/app/(app)/relationships/{page,[companyId]/page,search/page}.tsx`,
`docs/module-10-delivery.md`.

### Files Modified
- `src/actions/process.ts` — additive fact-change-log hook in both
  approve actions (Module 7, DL-021).
- `src/lib/process/universal-processor.ts` — additive structured
  promise-row extraction in Stage 5 (Module 7, DL-021).
- `src/app/(app)/companies/[id]/page.tsx`,
  `src/app/(app)/contacts/[id]/page.tsx` — wired to the real timeline,
  replacing permanently-stale empty-state stubs.
- `src/components/layout/app-sidebar.tsx` — added Relationships nav
  link.
- `docs/Architecture.md`, `docs/Database.md`, `docs/API.md` — Module 10
  documented; two pre-existing documentation gaps also closed (Module
  9's `coaching_goals` table was never documented in `Database.md`
  until now).
- `docs/decision-log.md` — appended DL-021, DL-022.

### Files Removed
- `src/components/companies/company-timeline.tsx`,
  `src/components/contacts/contact-timeline.tsx` — dead stub components,
  confirmed zero remaining importers before deletion.

### Database Migrations
`00021_memory_engine.sql` — two new tables (`promises`,
`fact_change_log`), additive, RLS enabled and forced. Applied and
verified in a full 21-migration clean-room run. `types:check-drift`
confirmed zero drift after regeneration.

### Breaking Changes
None. The additive hooks into Module 7's approve actions and pipeline
Stage 5 change no existing behavior — verified live with before/after
comparisons, not just typechecked.

### Security
RLS live-verified: zero cross-tenant read access on both new tables; a
direct write-spoofing attempt (`INSERT` under another user's `user_id`)
correctly rejected at the database level.

### Known Limitations
- Module numbering collision with the Master Spec's original roadmap
  (see Architecture Decisions above) — the original "Module 10"
  (Research + Pre-Call Brief) remains unbuilt and should be renumbered
  when prioritized.
- No automated Vitest coverage yet for `insights.ts` — verified via
  live manual/realistic-data testing instead.
- "Decision Maker History" is a filtered view of `fact_change_log`,
  not a dedicated concept with its own `is_decision_maker` flag.
- Response-time insight only counts outbound→inbound interaction pairs
  — email opens/clicks aren't part of this specific calculation.

---

## Module 9 — AI Sales Coach
**Date:** 2026-07-20
**Spec version:** v1.2.0
**Built on:** frozen v0.8.0 architecture

### Features Added
- **Coaching Dashboard**: overall stats, score trend chart, evidence-
  based strength/weakness patterns, active goals, recent calls.
- **Coaching History**: searchable, filterable (dimension, score range),
  paginated list of every coached call.
- **Call Scorecards**: all 9 real tracked dimensions, each with its
  score, AI explanation, and suggestion — "never display only numbers"
  enforced structurally, not just by convention.
- **Personal Improvement**: what improved/regressed/stayed consistent
  since the previous call for the same company, best/worst habit,
  highest-impact improvement, next objective, one concrete action to
  try next call — all deterministic, computed from already-scored data.
- **Pattern Detection**: recurring strengths/weaknesses across a
  rolling 10-call window, every claim backed by a visible evidence
  count/sample size — never invents a pattern from insufficient data
  (a hard `MIN_SAMPLE_SIZE` floor of 3 calls).
- **Weekly/Monthly Progress**: calendar-bucketed score averages.
- **Goal Tracking**: set per-dimension or overall-score targets, track
  against real scores, mark achieved/abandoned.
- **Hand-built SVG charts** (radar + trend line) — zero charting
  library dependency, per this delivery's explicit instruction.

### Architecture Decisions (DL-019, DL-020)
- **Zero new AI calls.** `coaching_scores`/`coaching_summaries` are
  read-only in this module, written exclusively by Module 7's Stage
  3c. Pattern/trend/progress analysis is deterministic statistical
  computation over already-scored data — reuses nothing from the AI
  Core because it needs nothing from it.
- **A real spec/reality gap, documented not hidden**: this module's own
  instruction listed 12 scorecard dimensions; the actual, frozen
  `coaching@1.0.0` agent scores 9. Built against the real 9 rather than
  inventing display fields for unscored data. Full reasoning in DL-019.
- **One new table** (`coaching_goals`) — everything else computed at
  read time, no second source of truth for derived data.

### Files Created
`supabase/migrations/00020_coaching_goals.sql`,
`src/types/coaching.ts`, `src/lib/validators/coaching.ts`,
`src/lib/coaching/{trends,patterns}.ts`, `src/actions/coaching.ts`,
`src/components/coaching/{radar-chart,trend-chart,scorecard,
personal-improvement,pattern-list,goal-tracker,coaching-history}.tsx`,
`src/app/(app)/coaching/{page,history/page,[interactionId]/page}.tsx`,
`docs/module-9-delivery.md`.

### Files Modified
- `src/components/layout/app-sidebar.tsx` — added Coaching nav link.
- `docs/Architecture.md` — Module 9 marked delivered; new "Deterministic
  Analysis Layer" architectural pattern documented for future modules.
- `docs/API.md`, `docs/Testing.md` — Module 9 documented.
- `docs/decision-log.md` — appended DL-019, DL-020.

### Database Migrations
`00020_coaching_goals.sql` — one new table, additive, RLS enabled and
forced. Applied and verified in a full 20-migration clean-room run.
`types:check-drift` confirmed zero drift after regeneration.

### Breaking Changes
None. Zero changes to any existing table, the AI Core, or the
Universal Processing pipeline.

### Performance
Live-tested at 50 coached calls / 450 dimension scores — pagination,
filtering, and full-history aggregation all under 5ms using only
Module 2's existing indexes.

### Security
RLS live-verified: zero cross-tenant read access across all coaching
tables; a direct write-spoofing attempt (`INSERT` under another user's
`user_id`) correctly rejected at the database level.

### Known Limitations
- Scorecard shows the real 9 dimensions, not this delivery's own
  12-dimension instruction list — see DL-019/DL-020 and this module's
  delivery doc for the full account and the recommended (unapproved)
  `coaching@2.0.0` follow-up.
- No automated Vitest coverage yet for the deterministic analysis
  functions — verified via live manual/synthetic-data testing instead.
- Weekly/monthly progress buckets by calendar period, not a rolling
  window.
- No Coaching entry in the mobile bottom nav (already at its documented
  5-item capacity) — reachable via desktop sidebar and in-context links.

---

## CTO Architecture Audit — Recommendations 1 & 2 Implemented
**Date:** 2026-07-20

Following the v0.8.0 CTO Architecture & Engineering Audit, implemented
the two approved, highest-ROI/lowest-risk recommendations. No schema
change, no application behavior change — see `docs/decision-log.md`
DL-018 for full reasoning.

- **Formalized `database.ts` regeneration**: the previously ad-hoc
  sandbox script is now `scripts/generate-database-types.py` (checked
  in, self-contained, documented) plus `scripts/check-types-drift.sh`
  (live-verified to actually catch drift — tested against both a real
  added column and a real uncovered RPC function). New `npm run
  types:generate` / `npm run types:check-drift` commands.
  `RELEASE-CHECKLIST.md` and `Development-Guide.md` updated with the
  exact procedure.
- **Found and fixed a real bug while building the drift checker**:
  three `real`-typed columns (`ai_requests.temperature`,
  `estimated_cost_usd`, `relationship_score_history.
  communication_frequency`) had been silently mistyped as `unknown` in
  the committed `database.ts` since Modules 6–7 — undetected because
  nothing had ever re-verified the file against the live schema.
  Fixed at the source (the generator's type-mapping table) and the
  corrected file regenerated, applied, and re-verified clean.
- **Added `server-only` to 6 genuinely server-only files**
  (`supabase/server.ts`, `supabase/middleware.ts` — confirmed safe in
  the Edge Runtime via an empirical build test — `entity-resolution/
  extract-hints.ts`, and the 4 AI prompt-builder files), after
  confirming zero Client Component importers for each.
- **Deliberately did NOT add it to 11 files** the audit's initial
  grep-based sweep had flagged, after checking actual usage: 6
  validators + 4 AI-output Zod schemas (confirmed one is already
  imported for a real runtime value by a Client Component — adding the
  guard would have broken the build) and `supabase/client.ts` (already
  has its own `"use client"` directive — a straightforward false
  positive in the original audit list). Reasoning for both categories
  documented in `Development-Guide.md`'s new "server-only Guard Policy"
  section.

`tsc`/`lint`/`build` all clean before and after, identical production
route sizes — zero regressions.

---

## v0.8.0 — Full Repository Production Verification
**Date:** 2026-07-20

Independent, repository-wide verification across Modules 1-8 before
Module 9 work began — see `docs/decision-log.md` DL-017 for full
findings. Real bugs found and fixed in four different modules (not
just Module 8):

- Removed dead navigation across the sidebar, mobile nav, and header
  search bar (`/search`, `/coaching`, `/interactions`, `/settings` —
  scaffolded speculatively since Module 1, never closed out).
- Consolidated a duplicate `Email` type declaration (`process.ts` vs
  `email.ts`) to one source of truth.
- Closed a gap in the ESLint config itself: `no-unused-vars` wasn't
  enabled, which is how two dead imports shipped in Module 8's first
  delivery. Enabling it surfaced (and led to fixing) a real
  silent-failure bug in the template manager, where three error
  handlers never actually displayed their errors on failure.
- Removed a stray Module-7-era scratch file (`test_schemas.ts`) that
  had been silently part of every `tsc` run since it was created.
- Completed two pieces of Module 8 that were built but not actually
  wired to anything: template variable validation (now enforced on
  save) and variable substitution (now connected end-to-end via a new
  `applyEmailTemplate` action and a template selector in the composer).
- Wired two previously-unreachable Server Actions
  (`cancelQueuedEmail`, `runEmailQueue`) to real UI — a cancel button
  on queued emails and a manual "send queued now" trigger.

Cross-tenant RLS re-verified live on all 17 public tables (seeded real
data, attempted real reads and writes from a second user session — not
just policy inspection). Full 19-migration clean-room run re-verified.
`tsc`/`lint`/`build` all clean, 21 routes, zero regressions.

---

## Module 8 — Email Agent (Outbound Communication Platform)
**Date:** 2026-07-20
**Spec version:** v1.2.0
**Built on:** frozen production baseline v0.7.0

### Features Added
- **Full email pipeline**: Draft → AI Assist → Approval → Queue →
  Provider → Webhook → Timeline → Analytics, every stage a real
  Server Action or database transition, resumable across a server
  crash (queue rows are claimed atomically, not held in memory).
- **AI email composer**: 10 email types (introduction, follow-up,
  meeting request, thank-you, cold outreach, relationship follow-up,
  recruiting, proposal follow-up, re-engagement, custom) via a new
  `email-composer@1.0.0` prompt — kept deliberately distinct from
  Module 7's post-call `email-generation@1.0.0` (different
  responsibility, not overlapping).
- **Email editor**: subject/body composer, desktop/mobile/plain-text
  preview modes, template variables (`{{contact_name}}`,
  `{{company_name}}`, `{{relationship_score}}`, `{{last_interaction}}`,
  `{{owner_name}}`) with visible-not-silent handling of unresolved
  variables.
- **Templates**: full CRUD, folders, categories, favorites, duplicate
  (version-history chain via `parent_template_id`), variable
  extraction/validation.
- **Resumable send queue**: atomic claiming (race-condition-safe,
  verified live with two concurrent claimers), exponential backoff on
  retryable failures, immediate dead-lettering on permanent failures,
  duplicate-send protection via a database-level unique constraint on
  `idempotency_key`.
- **Provider abstraction**: `EmailProvider` interface + Resend
  implementation — SES/Postmark/SendGrid are each one new file with
  zero changes to calling code.
- **Webhook processing**: `/api/webhooks/resend`, Svix-signature
  verified, handles delivered/opened/clicked/bounced/complained/
  deferred/sent events.
- **"Every email is an Interaction"**: approving an email creates
  exactly one `interactions` row — the existing timeline
  infrastructure every company/contact profile already queries, no
  parallel timeline component built or needed.
- **Search**: by subject, recipient, company, contact, template, date,
  status, provider.
- **Analytics dashboard**: sent/delivered/open rate/click rate/bounce
  rate/reply rate/time to reply, computed from real data.

### Files Created
`supabase/migrations/00019_email_platform.sql`,
`src/types/email.ts`, `src/lib/validators/email.ts`,
`src/lib/email/{sanitize,sanitize-client,variables,queue}.ts`,
`src/lib/email/providers/{types,resend,index}.ts`,
`src/lib/ai/prompts/email-composer.ts`,
`src/lib/ai/schemas/email-composer.ts`,
`src/actions/email.ts`,
`src/app/api/webhooks/resend/route.ts`,
`src/app/api/cron/process-email-queue/route.ts`,
`src/components/email/{email-composer,template-manager,
email-analytics,email-list}.tsx`,
`src/app/(app)/emails/{page,compose/page,templates/page}.tsx`,
`vercel.json`, `docs/module-8-delivery.md`.

### Files Modified
- `src/lib/ai/prompt-registry.ts` — registered `email-composer@1.0.0`.
- `src/components/layout/app-sidebar.tsx` — added Emails nav link.
- `src/app/(app)/contacts/[id]/page.tsx` — added "Send email" link.
- `docs/Database.md`, `docs/API.md`, `docs/AI-Agents.md` — Module 8
  documented; one stale "(planned, Module 8)" label in `API.md`
  corrected to reflect actual delivery.
- `docs/decision-log.md` — appended DL-015, DL-016.

### Database Migrations
`00019_email_platform.sql` — extends `emails` (additive: status,
provider, idempotency, retry, webhook timestamps, `updated_at`,
`ai_confidence_meta`); new `email_templates`, `email_queue`,
`email_events` tables; `count_emails_sent_today()` RPC. Applied and
verified in a full 19-migration clean-room run, twice.

### Breaking Changes
None. `emails` table extended additively — every existing column,
query, and Module 7 pipeline write (Stage 3c's email generation)
continues to work unchanged.

### Performance Improvements
- Atomic queue claiming (`UPDATE ... WHERE status = 'pending' ...
  RETURNING`) — no separate SELECT-then-UPDATE race window.
- Exponential backoff reuses Module 6's `callClaude` retry shape —
  one pattern, not reimplemented.
- Analytics computed via a single query + application-side aggregation
  from real `sent_at`-anchored rows, not N queries.

### Security Improvements
- HTML sanitization live-tested against 8 real XSS payloads — one code
  path for AI-generated and user-composed content.
- Webhook signature verification live-tested against valid/tampered/
  wrong-secret scenarios using Svix's real sign/verify functions.
- Prompt injection guarding on the one new free-text-to-AI path (custom
  email instructions).
- Daily sending limit enforced via a `STABLE` (not `SECURITY DEFINER`)
  function, verified to still respect RLS under cross-tenant access.
- RLS live-verified on all three new tables plus the extended `emails`
  table — zero cross-tenant visibility in every case.

### Known Limitations
- No live Resend API verification (no API key in this build
  environment — same category of gap as every AI-call path since
  Module 6/7).
- No email attachments (no verified Supabase Storage infrastructure,
  DL-010's reasoning still unresolved).
- Reply detection is schema-ready (`email_events.event_type` includes
  `replied`) but not implemented — Resend delivers replies as inbound
  email, not a webhook, requiring a separate parsing path.
- No automated stale-claim recovery for a queue row stuck in
  `processing` after a crash.
- Per-template performance analytics type-defined but not yet surfaced
  in a dedicated view.
- No dedicated multi-org load test at Module 7's 100/500/1000-row
  scale — this module's testing focused on per-stage correctness
  (queue logic, security, sanitization) over throughput benchmarking.

---
## Module 7 — Universal Processor (incl. Smart Entity Resolution)

**Date:** 2026-07-20
**Spec version:** v1.2.0

### Features Added
- **The Universal Processing Contract, 8-stage pipeline**: paste a QUO
  transcript + summary, select company/contact, click Process. Runs
  Call Processing (required), deterministic Relationship scoring, and
  Email + Coaching generation (concurrent). Produces CRM notes, a
  timeline entry, draft follow-up emails, a coaching report, and action
  items. Company/contact factual updates are staged as proposals
  (DL-001) — never written directly — with dedicated
  `approveCompanyUpdates`/`approveContactUpdates` actions applying them
  on explicit user confirmation through a field whitelist.
- **Smart Entity Resolution (Stage 0, Master Spec Section 18)**: the
  processor now detects the company/contact from the pasted transcript
  itself — phone number, DOT number, and email address extraction, then
  matched against existing companies/contacts via exact lookup and real
  `pg_trgm`-backed fuzzy name matching. Auto-fills the form on a
  high-confidence match, presents candidates to choose from when
  ambiguous, never silently creates a duplicate.
- **Relationship score history**: every relationship-score
  recalculation now writes a permanent history row (previous value +
  new value + supporting metrics) before updating the live score column
  — "never destroy historical relationship data" (Section 18.5) is now
  a real database guarantee, live-verified across multiple
  recalculations.
- **Entity resolution audit trail**: every match attempt (matched or
  not) is logged with its signal, confidence, and candidate count —
  "why did Vanessa pick this company" is always answerable.

### Files Created
`supabase/migrations/00018_relationship_history_and_entity_resolution.sql`,
`src/lib/entity-resolution/{extract-hints,match-company,match-contact,
index}.ts`, `src/components/process/entity-resolution-panel.tsx`,
`docs/module-7-delivery.md` (the pipeline itself — `src/lib/process/
universal-processor.ts`, `src/actions/process.ts`, prompts/schemas for
call-processing/email-generation/coaching, and the processor UI
components — predates this changelog entry; see the delivery doc's
Process Note).

### Files Modified
- `src/lib/process/universal-processor.ts` — Stage 3b now writes
  `relationship_score_history` before updating the live score.
- `src/components/process/processor-form.tsx` — reordered (transcript/
  summary now precede the selectors) and wired to
  `EntityResolutionPanel`.
- `src/actions/process.ts` — added `resolveEntities`.
- `src/lib/ai/prompt-registry.ts` — registered `entity-resolution@1.0.0`
  (Section 18.1 signal 5 — not yet called, see Known Limitations).
- `vanessa-master-spec.md` — bumped to v1.2.0, new Section 18 (The
  Universal Processing Contract — Smart Entity Resolution).
- `docs/Database.md`, `docs/API.md`, `docs/AI-Agents.md` — Module 7
  documented for the first time (a pre-existing gap, closed this
  session).
- `docs/decision-log.md` — DL-013 (already existed, pipeline reviews);
  DL-014 (Stage 0 — corrected from an initial duplicate-numbering
  mistake, see Known Limitations).

### Database Migrations
`00018_relationship_history_and_entity_resolution.sql` — two new tables
(`relationship_score_history`, `entity_resolution_log`), two new
`pg_trgm`-backed RPC functions. Applied and verified in a full
18-migration clean-room run. 16 tables total (was 14).

### Breaking Changes
None. `company_id`/`contact_id` remain required in `processCallSchema`
(the manual selectors are still the fallback/override path) — Stage 0
is additive, not a replacement for explicit selection.

### Performance Improvements
- Fuzzy name matching uses the real `pg_trgm` index via dedicated RPC
  functions, not an application-side similarity approximation (a
  regression caught and fixed before delivery — see Known Limitations).
- Email + Coaching generation run concurrently (not sequentially) after
  Call Processing succeeds.
- Stage 0 adds only fast indexed queries to the default path — no new
  AI call (the AI fallback signal is registered but not invoked yet).

### Security Improvements
- RLS re-verified live for every new surface: `match_companies_by_name`
  (even with another user's ID explicitly passed as a parameter),
  `entity_resolution_log`, `relationship_score_history` — zero
  cross-user visibility in all cases.
- DL-001's proposal-then-approve gate confirmed correctly implemented
  by reading `approveCompanyUpdates`/`approveContactUpdates` in full
  this session — explicit field whitelists, no blind trust of AI output.

### Known Limitations
- **Section 18.1 signal 5 (AI fuzzy matching) is registered but not
  wired in** — no live Anthropic API key available in this build
  environment to verify it end-to-end. Deterministic signals
  (phone/DOT/exact-and-fuzzy-name/email-domain) cover most real
  transcripts on their own.
- **The original 8-stage pipeline's three AI-call paths have never been
  exercised against a real Claude response**, for the same reason —
  typed contracts and database write paths are verified; live output
  quality is not, pending a real API key.
- `pg_trgm` similarity handles typos well but not word-level omission
  ("Lone Star" didn't match "Lone Star Freight" — below the 0.6
  threshold when a whole word is dropped, not when characters are
  merely misspelled). Documented, not a bug.
- **A process failure, recorded rather than hidden**: this session
  initially wrote a duplicate decision-log entry number and a
  conflicting Master Spec addition before checking that Module 7
  already existed — corrected before delivery (DL-014's own text
  documents the correction), but flagged here as a reminder to always
  inventory actual repository state before writing any spec addition,
  not just react to the visible conversation so far.
- No `module-7-delivery.md`, CHANGELOG entry, or README status existed
  for the original pipeline until this session — closed retroactively;
  flagged as a process gap worth watching for in any future long-running
  build where implementation and documentation could drift apart.

---
## Module 6 — AI Core: Claude Client & Agent Framework


**Date:** 2026-07-20
**Spec version:** v1.1.0

### Features Added
- **Agent framework** (`executeAgent()`) — the single approved path for
  every AI call in Vanessa. Handles: prompt registry lookup, per-user
  rate limiting (10-concurrent cap), Claude API call (with retry +
  timeout), JSON extraction (with fence/preamble repair), Zod validation,
  confidence extraction, provenance metadata (DL-002), and audit trail
  writing — all in one call that agents consume by providing just a
  prompt ID, context, and output schema.
- **Claude client** (`callClaude()` / `streamClaude()`) — with
  exponential backoff retries (3 attempts, 1s/2s/4s), 60s timeout, and
  non-retryable error detection (auth failures, content policy).
  Streaming support for latency-sensitive agents (Pre-Call Brief).
- **Prompt registry** — all 7 LLM-calling agents registered with
  versioned IDs (`<agent>@<semver>`), model, temperature, max tokens.
  Unregistered prompt IDs are hard errors, not silent fallbacks.
- **Response parser** — extracts JSON from Claude's response text,
  handling markdown fences, preamble text, and trailing commentary.
  The only place in the codebase that touches raw AI response text.
- **Context builders** — pure functions that transform company/contact/
  interaction records into the XML context blocks agents inject into
  prompts (Master Spec Section 6.3 rule 2).
- **Rate limiter** — in-memory per-user cap of 10 concurrent AI calls
  (Section 9.5). Process-local for Phase 1's single-user scale,
  interface-compatible with a future Redis/Supabase backing store.
- **Cost tracker** — per-model USD cost estimation from token counts,
  written into the audit trail for every call.
- **AI audit trail** (`ai_requests` table, migration 00017) — every AI
  call records: agent, prompt version, model, provider, token counts,
  estimated cost, execution time, retry count, validation result,
  input/output hashes, status, and optional entity references.

### Files Created
`supabase/migrations/00017_ai_requests.sql`,
`src/lib/ai/{types,prompt-registry,claude,agent,response-parser,
cost-tracker,rate-limiter,context-builder,index}.ts`,
`docs/module-6-delivery.md`.

### Files Modified
- `package.json` — added `@anthropic-ai/sdk`.
- `src/types/database.ts` — regenerated with `ai_requests` table.
- `docs/Database.md` — migration 00017 and `ai_requests` documented.
- `docs/Development-Guide.md` — AI Core rules section added.
- `docs/decision-log.md` — appended DL-012.

### Database Migrations
`00017_ai_requests.sql` — new `ai_requests` table with RLS enabled/
forced, CHECK constraints on `status` and `provider`. 14 tables total
(was 13). Full 17-migration clean-room run: zero errors.

### Breaking Changes
None. Zero client bundle impact (all AI Core files are `server-only`).

### Performance Improvements
- All AI infrastructure is server-only — zero added client JS.
- Streaming support (`streamClaude()`) ready for Pre-Call Brief's <3s
  latency target (Module 10).
- Rate limiter prevents runaway concurrent calls from burning API quota.

### Security Improvements
- Every AI Core file uses `import "server-only"` — accidental client
  import is a build-time error.
- API key never leaves the server; never logged.
- All AI output validated with Zod before any database write — malformed
  responses produce an `AI_ERROR`, never a silent accept.
- CHECK constraints on `ai_requests.status` and `provider` prevent
  garbage audit data.

### Known Limitations
- Rate limiter is process-local (in-memory `Map`), correct for Phase 1's
  single-process deployment but not for Phase 3's potential multi-instance
  scale — would need Redis/Supabase backing then. The acquire/release
  interface stays the same regardless of backing store.
- No Grok client implemented yet (raw `fetch()` — deferred to the first
  agent that actually needs it, per "simplicity over speculative
  abstraction" in Development-Guide.md).
- Agent framework's real end-to-end test against live Claude API
  responses happens in Module 7 when the first real agent runs through
  it — Module 6's verification confirmed the framework compiles, passes
  typed contracts, and writes correct audit records, but hasn't yet
  exercised the full parse → validate → write loop against a real
  Claude response (no API key in the sandbox build environment).

---
## Module 5 — Lead Import


**Date:** 2026-07-20
**Spec version:** v1.1.0

### Features Added
- CSV upload → column mapping → preview → import wizard
  (`/companies/import`), with auto-mapping of CSV headers to company
  fields and a live preview table before committing.
- Duplicate detection (DOT number exact match, or case-insensitive
  name+state match) via one upfront query rather than per-row —
  naturally catches duplicates both against existing data and within the
  same file.
- Partial-success import: every row is independently classified as
  imported / skipped (duplicate) / errored; one bad row never blocks the
  rows around it; every non-imported row's reason is recorded.
- Idempotent re-imports: a SHA-256 file hash warns the user before they
  even map columns if they've already imported an identical file, and
  duplicate detection makes re-running a full import safe regardless.
- Import rollback: every company an import creates is tagged
  (`lead_import_id`), so the whole import's effect can be undone
  (soft-deleted) as one action from the import history view.
- Import history / audit log view with per-import counts and status.

### Files Created
`supabase/migrations/00016_lead_import_tracking.sql`,
`src/types/lead-import.ts`, `src/lib/csv/parse.ts`,
`src/lib/validators/lead-import.ts`, `src/actions/import.ts`,
`src/components/import/{import-wizard,import-history}.tsx`,
`src/app/(app)/companies/import/page.tsx`,
`docs/module-5-delivery.md`.

### Files Modified
- `src/app/(app)/companies/page.tsx` — added an "Import" link.
- `package.json` — added `papaparse` + `@types/papaparse`.
- `docs/Database.md` — migration 00016 documented, new FK relationship
  (`companies.lead_import_id`) added to the relationship table.
- `docs/API.md` — Module 5 import actions documented.
- `docs/decision-log.md` — appended DL-010, DL-011.

### Database Migrations
`00016_lead_import_tracking.sql` — additive: `lead_imports.parsed_rows`
(jsonb), `lead_imports.file_hash` (text), `companies.lead_import_id`
(uuid FK, `ON DELETE SET NULL`), plus supporting indexes. Applied and
verified in a full 16-migration clean-room run; table count unchanged
(13) — purely additive.

### Breaking Changes
None. Full `tsc`/`build`/`lint` re-run across the entire accumulated
codebase (Modules 1–5) — zero regressions.

### Performance Improvements
- One upfront duplicate-detection query instead of one per row.
- Per-row inserts (not batched) — a deliberate trade-off documented in
  DL-010: batched multi-row INSERT would abort the whole batch on any
  one row's constraint violation, breaking the partial-success guarantee
  this delivery explicitly required.
- File size (5 MB) and row count (1000, Master Spec Section 9.5) capped
  up front, before any parsing work begins.

### Security Improvements
- File size/row limits enforced before any parsing, preventing a
  malicious upload from consuming excessive server resources.
- CSV parsing runs server-only (`import "server-only"` in
  `src/lib/csv/parse.ts`) — never executes in the browser.
- RLS re-verified live for the new surfaces this module touches
  (`lead_imports`, `companies.lead_import_id`) under a second user's
  session — zero cross-user visibility.
- Deliberately avoided introducing Supabase Storage bucket/RLS
  infrastructure that this project's build environment cannot verify
  live the way every other RLS policy here has been proven (DL-010) —
  parsed rows are stored in the already-RLS-proven `lead_imports` table
  instead.

### Known Limitations
- **CSV only, not Excel (.xlsx)** — Master Spec Section 12 lists both;
  Excel parsing needs a different library and different edge cases
  (sheets, formulas, cell formatting), deferred as a follow-up rather
  than rushed alongside everything else in this module.
- No live/streaming progress reporting during `executeImport` — bounded
  by the 1000-row cap instead, since Phase 1 has no background-job
  infrastructure (that's Phase 2's n8n layer).
- Non-UTF-8 file encodings are not auto-detected or transcoded — a
  Windows-1252-encoded Excel export with special characters will show
  mis-decoded characters. Guidance: re-save as UTF-8 CSV.
- No automated Vitest/Playwright coverage yet, though this module's
  manual/live verification (a deliberately messy realistic dataset,
  idempotency re-run, rollback, RLS) is the most thorough of any module
  so far — see `docs/module-5-delivery.md` Section 15.
- **A real bug was found and fixed during this module's own
  verification, not before shipping to a user**: fleet-size parsing
  originally coerced invalid input like `"not_a_number"` into a silent,
  wrong `0` rather than rejecting it (DL-011). Fixed and re-verified
  live before this delivery. Flagged here as a reminder that this
  module's dataset-based testing approach — not just clean happy-path
  checks — is what caught it, and is worth continuing for future
  data-ingestion-heavy modules.

---
## Module 4 — Contact Management


**Date:** 2026-07-20
**Spec version:** v1.1.0

### Features Added
- Full contact CRUD: create, list (filterable by search/role), view,
  edit, soft-delete.
- Contact profile with the same Facts/AI split pattern as company
  profiles (Module 3), plus a new **Company history** section rendering
  every `contact_companies` row.
- Company-relocation logic (`linkContactToCompany` /
  `syncContactCompanyLink`): moving a contact's current company closes
  out the previous `contact_companies` row (`is_current=false`,
  `ended_at` set) and upserts the new one as current — the concrete
  implementation of "if the contact changes companies, the relationship
  stays." Verified live against the real schema.
- Company selector in the contact form, populated server-side (no
  client-fetch waterfall).

### Files Created
`src/types/contact.ts`, `src/lib/validators/contact.ts`,
`src/actions/contacts.ts`,
`src/components/contacts/{contact-card,contact-filters,contact-form,
contact-facts,contact-ai,contact-timeline,contact-history,
contact-deactivate-button}.tsx`,
`src/app/(app)/contacts/page.tsx`,
`src/app/(app)/contacts/new/page.tsx`,
`src/app/(app)/contacts/[id]/page.tsx`,
`src/app/(app)/contacts/[id]/edit/page.tsx`,
`docs/module-4-delivery.md`.

### Files Modified
- `docs/API.md` — Module 4 contact actions section added.
- `docs/decision-log.md` — appended DL-008, DL-009.

### Database Migrations
None.

### Breaking Changes
None. Full `tsc`/`build`/`lint` re-run across the entire accumulated
codebase (Modules 1–4) — zero regressions.

### Performance Improvements
- `getContacts` batches company lookups into a single `IN (...)` query
  rather than one per contact — no N+1.
- No embedded Supabase queries used anywhere in `contacts.ts` (see Known
  Limitations) — a deliberate three-round-trip profile fetch instead of
  a single embedded one, trading a small amount of latency for zero
  type-safety compromise.

### Security Improvements
- Live re-verification of `contact_companies`' subquery-based RLS policy
  under Module 4's actual write patterns (not just Module 2's original,
  simpler proof) — confirmed zero cross-user visibility.
- `deleteContact()` is a soft delete, consistent with Module 3's DL-006
  reasoning.

### Known Limitations
- **No embedded Supabase queries in `contacts.ts`, by design.**
  `database.ts`'s generated types carry empty `Relationships: []`
  (Module 2's introspection-based generator doesn't extract FK
  relationship metadata — open since Module 2, re-confirmed still open
  in DL-008). Rather than use a type assertion to force an embedded
  `.select("*, company:companies(...)")` through, contact/company/history
  data is assembled from separate, fully-typed queries and joined in
  application code. Correct and type-safe today; revisit as a pure
  performance optimization once `database.ts` is regenerated with real
  relationship metadata (still blocked on Docker availability for the
  official `supabase gen types` CLI).
- **DL-009**: `contact_companies.company_id` is `ON DELETE CASCADE`
  (Module 2). A hard delete of a company (which the application itself
  never performs — `deleteCompany()` is a soft delete) would remove that
  company's history from a contact's `contact_companies` record. Not
  currently reachable through any shipped Server Action; documented as a
  deferred schema consideration for whoever next touches company
  deletion, rather than fixed as an unplanned schema change in this
  module.
- No automated Vitest/Playwright tests yet for contact validators or the
  relocation flow — verified via live manual query execution instead
  (`docs/module-4-delivery.md` Section 15), same pattern as every prior
  module.

---
## Module 3 — Company Management


**Date:** 2026-07-20
**Spec version:** v1.1.0

### Features Added
- Full company CRUD: create, list (filterable by search/type/stage),
  view, edit, soft-delete (deactivate).
- Company profile page with a physically separated Facts / AI Insights
  layout (Section 13.2's visual language — emerald `FACT` pill vs. violet
  `AI` pill, two distinct bordered containers).
- URL-param-backed filter bar (search, company type, lead stage) —
  filters survive navigation and are bookmarkable.
- Relationship-memory timeline placeholder on the company profile —
  honest empty state (Module 7 populates it), not a stub.
- 8 new documentation files under `/docs`: `Architecture.md`,
  `Database.md`, `AI-Agents.md`, `API.md`, `Deployment.md`,
  `Development-Guide.md`, `Testing.md`, `RELEASE-CHECKLIST.md` —
  written ahead of Module 3's implementation per this delivery's
  instruction to strengthen the engineering foundation before continuing.

### Files Created
`src/types/company.ts`, `src/lib/validators/company.ts`,
`src/actions/companies.ts`,
`src/components/companies/{company-card,company-filters,company-form,
company-facts,company-ai,company-timeline,company-deactivate-button}.tsx`,
`src/app/(app)/companies/page.tsx`,
`src/app/(app)/companies/new/page.tsx`,
`src/app/(app)/companies/[id]/page.tsx`,
`src/app/(app)/companies/[id]/edit/page.tsx`,
`eslint.config.mjs`, `docs/{Architecture,Database,AI-Agents,API,
Deployment,Development-Guide,Testing,RELEASE-CHECKLIST}.md`,
`docs/module-3-delivery.md`.

### Files Modified
- `package.json` — `@supabase/ssr` bumped `^0.5.2` → `^0.12.3` (DL-007).
- `.eslintrc.json` deleted, replaced by `eslint.config.mjs` (DL-007).
- `postcss.config.mjs` — named export fixed (ESLint warning).
- `src/app/(app)/companies` route files use Next.js 15's `Promise`-wrapped
  `params`/`searchParams` (first modules to hit a dynamic route / search
  params consumer).
- `docs/decision-log.md` — appended DL-006, DL-007.

### Database Migrations
None.

### Breaking Changes
None to shipped functionality. The `@supabase/ssr` and ESLint config
changes are dependency/tooling fixes with zero behavioral change to
Modules 1–2 — verified via a full `tsc`/`build`/`lint` re-run across the
entire accumulated codebase.

### Performance Improvements
- Company list query uses existing Module 2 indexes for every filter
  except free-text search, which currently falls back to `ilike` (not
  yet routed through `universal_search()` / `pg_trgm` — see Known
  Limitations).
- All four new/changed routes stay within the established First Load JS
  budget (largest: 1.92 kB for `/companies`).

### Security Improvements
- Live RLS re-verification using Module 3's actual query shapes (insert,
  filtered select, update, soft-delete), not just Module 2's original
  proof — confirms the schema-level guarantee still holds under real
  application query patterns.
- `deleteCompany()` implemented as a soft delete rather than a hard
  delete, avoiding a destructive operation on a table that anchors
  interactions/contacts/action_items (DL-006).

### Known Limitations
- **Two dependency defects found and fixed during this module, not
  Module 3 code bugs**: a stale `@supabase/ssr` version whose type
  declarations referenced a since-removed `supabase-js` internal path
  (silently broke typed mutations — see DL-007 for full diagnosis), and
  ESLint 9's flat-config requirement breaking the legacy `.eslintrc.json`
  `next build` had been quietly tolerating. Both are now fixed, but flag
  that Modules 1–2's dependency ranges had drifted from what they were
  actually tested against by the time Module 3 exercised them more
  deeply — worth periodically re-verifying pinned ranges even between
  modules that don't touch `package.json`.
- The company list's free-text search (`ilike` on name/city/owner_name)
  is not index-accelerated for `city`/`owner_name` and doesn't use
  `universal_search()`'s ranked full-text path — acceptable at Phase 1's
  data volume, intended to be superseded by Module 11's Universal Search
  for anything beyond this page's own quick filter.
- No automated Vitest/Playwright tests yet for the company validators or
  CRUD flow — verified via live manual query execution against the real
  schema instead (documented in `docs/module-3-delivery.md` Section 15).
  Both are named as first candidates in `docs/Testing.md`.

---
## Module 2 — Database Schema & Migrations


**Date:** 2026-07-20
**Spec version:** v1.1.0

### Features Added
- Complete Phase 1 database schema: 13 tables across `public` and
  `embeddings` schemas, 7 enums, 59 indexes, 13 RLS policies, full-text
  search on `companies`/`contacts`/`interactions`, fuzzy-name search via
  `pg_trgm`, semantic search infrastructure via `pgvector`.
- Two Postgres functions: `search_interactions()` (vector similarity) and
  `universal_search()` (ranked full-text across companies/contacts/
  interactions in one call).
- AI provenance columns (`ai_confidence_meta`) on `companies`, `contacts`,
  `interactions`, implementing Decision Log DL-002 from Module 1 — every
  AI-written field group now carries `{ confidence, prompt_version,
  model_version, generated_at }` with a database-enforced shape guard.
- `supabase/seed.sql` and `supabase/config.toml` for local development.

### Files Created
- `supabase/migrations/00001_extensions.sql` through `00015_ai_provenance.sql`
  (15 files)
- `supabase/seed.sql`
- `supabase/config.toml`
- `docs/module-2-delivery.md`

### Files Modified
- `src/types/database.ts` — regenerated in full from the live, verified
  schema (previously Module 1's honest empty placeholder). Every other
  Module 1 file is unchanged; backward compatibility confirmed by a clean
  `tsc --noEmit` and `next build` re-run against the new types.
- `docs/decision-log.md` — appended DL-004, DL-005.

### Database Migrations
15 migrations, `00001`–`00015`. See `docs/module-2-delivery.md` Section 3
for the full table. All applied and verified end-to-end against a live
Postgres 16 + pgvector instance; zero errors on the final clean-room run.

### Breaking Changes
None. `database.ts` widened from empty to populated — additive from the
perspective of every existing caller (Section 0 of the module-2 delivery
doc has the full compatibility analysis).

### Performance Improvements
- Generated `tsvector` columns (not query-time `to_tsvector()`) keep
  full-text search fast as data grows.
- Composite indexes matched to actual planned query shapes (e.g.
  `(user_id, lead_stage)`) rather than single-column indexes requiring
  bitmap ANDs.
- Fixed a missing index (`embeddings.companies.user_id`) found during the
  FK-coverage quality gate — closes an asymmetry versus its sibling table.

### Security Improvements
- RLS enabled **and forced** (`FORCE ROW LEVEL SECURITY`) on all 13
  tables — protects against a future misconfigured service-role context
  bypassing RLS as the table owner (DL-005).
- Every policy given an explicit `WITH CHECK`, not relying on Postgres's
  implicit USING-as-WITH-CHECK behavior for `FOR ALL` policies (DL-005).
- Five free-text columns that Section 3.2 documents as closed value sets
  now enforce those sets via CHECK constraints, closing a data-integrity
  gap where a typo could silently write an unrecognized value (DL-004).
- RLS isolation and cross-user write rejection proven with live queries
  under a non-superuser role, not assumed from policy text.

### Known Limitations
- Types in `src/types/database.ts` were generated by introspecting a
  local Postgres instance with all migrations applied, not via
  `supabase gen types typescript --linked`, because the sandboxed build
  environment has no Docker/Podman runtime for the CLI's postgres-meta
  container. Functionally equivalent (verified column-for-column against
  the same applied schema) but should be regenerated with the official
  command against the real hosted project once one exists — see the
  header comment in `database.ts` for the exact command.
- Generated (`fts`) columns are typed as `unknown` in `database.ts`
  rather than excluded from `Insert`/`Update` shapes, since the hand-built
  generator doesn't yet detect `GENERATED ALWAYS AS` columns. Harmless —
  Postgres rejects writes to them regardless — but the official CLI
  output would model this more precisely.
- `ivfflat` vector indexes were created against empty tables; Postgres
  logs an expected low-recall notice. Re-indexing (`REINDEX INDEX
  idx_emb_*_vec`) after Module 7 populates real embeddings is the correct
  follow-up and is not yet scheduled as a task anywhere.
- The full verification suite ran against a local Postgres 16 + pgvector
  instance standing in for Supabase's hosted Postgres. Behavior is
  expected to be identical (same engine, same extensions) but has not yet
  been re-run against an actual Supabase project.

---

## Module 1 — Project Scaffold & Authentication
**Date:** 2026-07-20
**Spec version:** v1.0.0 (delivered before the Section 17 addendum existed)

### Features Added
- Next.js 15 App Router project scaffold: strict TypeScript, Tailwind
  configured with Vanessa's design tokens (Section 13.1), ESLint.
- Supabase Auth: sign up (with email confirmation), log in, log out —
  all as validated Server Actions returning a uniform `ActionResult<T>`.
- Three separated Supabase client contexts: browser (`client.ts`), server
  (`server.ts`, cookie-based session), and admin (`admin.ts`, service-role,
  `server-only`-guarded, unused until Module 5).
- Route protection via `middleware.ts` (fast-path redirect) plus a
  layout-level auth re-check (defense in depth).
- Authenticated app shell: collapsible sidebar (desktop/Chromebook),
  bottom navigation (mobile), header with search entry point and user
  menu.
- Working dashboard placeholder — real content backed by a real Server
  Action, not a stub (DL-003).

### Files Created
`package.json`, `tsconfig.json`, `next.config.ts`, `tailwind.config.ts`,
`postcss.config.mjs`, `.eslintrc.json`, `.gitignore`, `.env.example`,
`middleware.ts`, `src/app/layout.tsx`, `src/app/page.tsx`,
`src/app/globals.css`, `src/app/(auth)/layout.tsx`,
`src/app/(auth)/login/page.tsx`, `src/app/(auth)/signup/page.tsx`,
`src/app/(auth)/callback/route.ts`, `src/app/(app)/layout.tsx`,
`src/app/(app)/dashboard/page.tsx`, `src/lib/supabase/{client,server,
admin,middleware}.ts`, `src/lib/validators/auth.ts`,
`src/lib/utils/{errors,cn}.ts`, `src/actions/auth.ts`,
`src/components/auth/{login-form,signup-form}.tsx`,
`src/components/layout/{app-sidebar,mobile-nav,app-header,user-menu}.tsx`,
`src/components/ui/{button,input,label,form-error}.tsx`,
`src/types/database.ts` (placeholder — replaced in Module 2),
`docs/decision-log.md` (seeded with DL-001, DL-002, DL-003),
`docs/module-1-delivery.md`, `README.md`.

### Files Modified
None (first module).

### Database Migrations
None. Uses Supabase Auth's built-in `auth.users` only.

### Breaking Changes
None (first module).

### Performance Improvements
- Server Components by default; only interactive leaves (forms, nav
  active-state, user menu) are Client Components.
- Fonts self-hosted at build time via `next/font` — no runtime request to
  Google Fonts from the user's browser.
- All routes verified under 115 KB First Load JS.

### Security Improvements
- `admin.ts` marked `server-only`, unused until Module 5, so a Client
  Component accidentally importing it fails at build time rather than
  leaking the service-role key.
- Every Server Action re-derives the session from cookies rather than
  trusting client-supplied identity.
- Auth enforced twice: middleware (fast path) and layout (defense in
  depth) — a mis-scoped middleware matcher can't alone expose a route.

### Known Limitations
- `next@15.0.3` (initial dependency choice) carried a disclosed CVE
  (CVE-2025-66478); caught and bumped to `15.5.20` before delivery.
- Font fetching (`next/font`) fails in the sandboxed build environment,
  which has no outbound access to `fonts.googleapis.com`. Confirmed to be
  a build-environment network restriction, not a code defect, by
  temporarily stubbing the font import and re-running a full clean build
  (zero errors). Will build normally on Vercel.
- No automated tests yet (Vitest/Playwright setup deferred to Module 2
  per the original module plan, since there was nothing schema-backed to
  test against in Module 1).
