# Module 7 — Universal Processor (incl. Smart Entity Resolution)

Delivered under Master Specification v1.2.0. Order follows Section
17.12. This document was never written when the core 8-stage pipeline
was first built (a gap discovered and closed in this session — see
Section 16, Process Note). It covers the complete module: the original
pipeline plus this session's Stage 0 (Smart Entity Resolution) addition.

## 0. Pre-Implementation Reviews

The original 8-stage pipeline's reviews are recorded in full in
**DL-013** (Dependency Impact, Technical Debt, Universal Processing
Architecture, Performance, Security, Database Impact — 6 reviews).
Stage 0's reviews are recorded in **DL-014**, which also documents a
correction: DL-014 was first drafted as a duplicate "DL-013" before this
session discovered the existing entry, and was renumbered — see Section
16.

## 1. Functional Specification

**Original scope** (DL-013): paste a QUO transcript + summary, select a
company (and optionally a contact), click Process. The system runs Call
Processing (required), Relationship scoring (deterministic), and Email +
Coaching generation (concurrent, optional) — producing CRM notes, a
timeline entry, draft follow-up emails, a coaching report, and action
items, with company/contact factual updates staged as proposals (DL-001)
rather than written directly.

**This session's addition** (Master Spec Section 18): the company/
contact no longer have to be manually selected first. A new Stage 0 runs
ahead of the existing pipeline, extracting phone numbers, DOT numbers,
and email addresses from the pasted text and matching them against the
user's existing companies/contacts — auto-filling the selectors on a
high-confidence match, presenting choices on an ambiguous one, and never
silently creating a duplicate.

## 2. UX/UI Specification

Three-state client component (form → processing → results), matching
the wizard pattern `ImportWizard` established in Module 5. This
session's addition: an `EntityResolutionPanel` between the transcript
textarea and the manual company/contact selectors — a "Detect from
transcript" button that shows either a green "matched" confirmation
(with the signal and confidence shown, e.g. "phone, 95% confidence") or
a row of candidate buttons to pick from, and auto-fills the selectors
below on a match. The manual selectors remain fully present and
functional underneath — Stage 0 is an accelerator, never the only path.

## 3. Database Changes

**Original** (DL-013): none — Module 7 writes only to tables Module 2
already shipped.

**This session** — migration `00018_relationship_history_and_entity_
resolution.sql`: two new tables (`relationship_score_history`,
`entity_resolution_log`) and two new `pg_trgm`-backed RPC functions
(`match_companies_by_name`, `match_contacts_by_name`). Applied and
verified in a full 18-migration clean-room run; 16 tables total (was
14 after Module 6).

## 4. API Contracts

`docs/API.md`'s Module 7 section (added in this session, since it was
never written) documents `processCall`, `approveCompanyUpdates`,
`approveContactUpdates`, and this session's new `resolveEntities`.

## 5. TypeScript Interfaces

`src/types/process.ts` — `ProcessCallInput`, `ProcessCallResult`,
`StageStatus`. This session adds `src/lib/entity-resolution/`'s
`CompanyMatchResult`/`ContactMatchResult`/`*MatchCandidate`/`*MatchHints`
types, re-exported via `src/lib/entity-resolution/index.ts`.

## 6. Folder Structure

```
src/types/process.ts
src/lib/validators/process.ts
src/lib/process/universal-processor.ts        (the 8-stage pipeline)
src/lib/ai/prompts/{call-processing,email-generation,coaching}.ts
src/lib/ai/schemas/{call-processing,email-generation,coaching}.ts
src/lib/ai/relationship-scoring.ts             (deterministic, Agent 5)
src/actions/process.ts
src/components/process/{processor-form,processor-client,
  processing-progress,processor-results}.tsx
src/app/(app)/process/page.tsx

  ── added this session ──
src/lib/entity-resolution/{extract-hints,match-company,match-contact,index}.ts
src/components/process/entity-resolution-panel.tsx
supabase/migrations/00018_relationship_history_and_entity_resolution.sql
```

## 7. Server Actions

`processCall`, `approveCompanyUpdates`, `approveContactUpdates`
(original); `resolveEntities` (this session — added to the existing
`process.ts` file, not a parallel one, per Development-Guide.md's
"prefer composition over duplication").

## 8. Components

Original: `ProcessorForm`, `ProcessorClient`, `ProcessingProgress`,
`ProcessorResults`. This session: `EntityResolutionPanel`, wired into
`ProcessorForm` between the transcript input and the manual selectors
(the form was reordered — transcript/summary now come before the
selectors, since Stage 0 needs the text to already be present to detect
anything from it).

## 9. Validation

`processCallSchema` (original). This session's `resolveEntities` has no
separate Zod schema — its only input is the transcript/summary strings
already validated by `processCallSchema` when the form ultimately
submits; `resolveEntities` itself just checks for a non-trivial-length
transcript before running.

## 10. Security Review

**Original** (DL-013): `processCall` re-derives session from cookies;
RLS enforces company/contact/interaction ownership on every read/write;
AI output for company/contact updates is never written directly to fact
columns (DL-001's gate implemented here for the first time); every AI
call goes through `executeAgent()`, no direct SDK calls.

**This session**: `matchCompany`/`matchContact` rely on RLS as the real
enforcement boundary for the underlying `companies`/`contacts` queries —
verified live: a second user's session querying `match_companies_by_name`
with the FIRST user's `user_id` explicitly passed as a parameter still
returns zero rows, because RLS's `FORCE ROW LEVEL SECURITY` on
`companies` applies inside the RPC function's query regardless of what
parameter value is passed. `entity_resolution_log` and
`relationship_score_history` both have RLS enabled and forced,
re-verified live for a second user (zero rows visible).

## 11. Performance Review

**Original** (DL-013): three LLM calls per `processCall()`, Email +
Coaching concurrent (not sequential) after Call Processing succeeds;
company/contact fact updates deferred to a separate cheap approval
action rather than blocking the main pipeline; no client-size limit
beyond the existing 5MB Server Action body cap (Module 1); no streaming
for Call Processing (needs the full structured JSON object, not useful
to stream partially).

**This session**: Stage 0's deterministic signals (phone/DOT/email) run
as ordinary indexed queries — the fuzzy-name path uses the real
`pg_trgm` index via a dedicated RPC rather than fetching every company
into application memory and scoring similarity in JavaScript (an
approach this session's first draft used and then replaced before
delivery — see Section 14). Stage 0 adds at most a handful of fast
indexed queries ahead of the existing pipeline, not a new AI call on the
default path (the AI fallback, signal 5, is registered but not called).

## 12. Testing Strategy

**Original** (per DL-013's review — the AI-call paths were never
live-verified end-to-end, since this build environment has no
Anthropic API key; the framework's typed contracts, database write
paths, and DL-001 approval-gate logic were verified by inspection and
`tsc`/`build`).

**This session — genuinely new live verification**:
1. Full 18-migration clean-room run, zero errors.
2. Fuzzy company-name matching tested against realistic typos and
   partial names: "Acme DSP Logistic" (missing final "s") correctly
   matched "Acme DSP Logistics" at 0.85 similarity; "Border Trucking"
   (dropped middle word) matched "Border Line Trucking Co" at 0.67; a
   genuinely unrelated name correctly returned zero candidates. One
   honest finding, not a bug: "Lone Star" (two of three words from
   "Lone Star Freight") fell below the 0.6 auto-select threshold —
   expected `pg_trgm` behavior for word-level omission rather than
   character-level typos, documented in Known Limitations.
3. Contact fuzzy matching verified the same way ("Jordn Reyes" → "Jordan
   Reyes" at 0.67 similarity).
4. RLS isolation verified live on `match_companies_by_name`,
   `entity_resolution_log`, and `relationship_score_history` for a
   second user session — zero cross-user visibility in every case.
5. Relationship score history verified end-to-end: two consecutive
   recalculations (45→62→71) both preserved as separate rows with
   correct `previous_score` linkage, while the live
   `companies.ai_relationship_score` column correctly reflects only the
   latest value.
6. Deterministic hint extraction verified against a realistic
   transcript-shaped sample containing two different phone formats, a
   `DOT#` reference, and an email — all four extracted correctly.

## 13. Self-Review

Original pipeline: single implementation of the 8-stage contract (no
duplicated orchestration logic between `process.ts` and
`universal-processor.ts` — the former is a thin `ActionResult` wrapper,
confirmed by reading both files in full this session). DL-001's
proposal-then-approve gate correctly implemented — verified by reading
`approveCompanyUpdates`/`approveContactUpdates`'s field whitelists.

This session's additions: `matchCompany`/`matchContact` share the same
confidence-threshold constants and audit-logging pattern (not
duplicated per-entity-type logic beyond what's genuinely different
about companies vs. contacts). `extractHints` is a pure function with no
agent-framework dependency, correctly kept separate from the matching
functions that do need database access — composition, not one giant
function. Relationship history write happens in exactly one place
(Stage 3b of `universal-processor.ts`), not duplicated anywhere.

## 14. Issues Found & Fixed (this session)

1. **Process failure, not a code bug**: this session began by writing a
   duplicate `DL-013` decision log entry and a new Master Spec Section
   18 without first checking whether Module 7 already existed. It did —
   extensively. Caught mid-mistake, corrected: the duplicate entry was
   renumbered to DL-014 and rewritten to correctly describe Section 18
   as extending the already-shipped 8-stage pipeline with a new Stage 0,
   not competing with it. Recorded here rather than silently smoothed
   over, consistent with this project's own standing practice.
2. **Fuzzy matching used a JavaScript approximation instead of the real
   `pg_trgm` index on the first draft.** `match-company.ts`'s first
   version fetched every active company into application memory and
   scored similarity with a hand-written bigram-overlap function —
   working, but strictly worse than using the trigram index Module 2
   already built and indexed (`idx_companies_name_trgm`). Replaced
   before delivery with `match_companies_by_name()`/
   `match_contacts_by_name()`, two new Postgres functions using the real
   `similarity()` operator against the existing index.
3. **Migration/verification ordering bug**: the RPC functions were
   appended to migration `00018` after an earlier clean-room run had
   already applied that file's initial version (tables only, no
   functions yet) — so the live-verification queries against the RPC
   functions initially failed with "function does not exist," even
   though the migration file on disk was correct. Diagnosed by checking
   `pg_proc` directly, confirmed the file had the functions but the
   database didn't, and fixed with a fresh full clean-room re-run.
   Genuinely useful discovery for `docs/Development-Guide.md`'s
   migration workflow: editing a migration file after an already-applied
   clean-room run silently invalidates that run's completeness — always
   re-run the full clean-room sequence after any edit to a migration
   file still being iterated on, not just once at the start.
4. **`relationship_score_history` was specified (Section 18.5) but not
   yet wired into the existing pipeline** — `universal-processor.ts`'s
   Stage 3b still only updated the live `ai_relationship_score` column
   in place, since the history table didn't exist when that code was
   originally written. Fixed by inserting a history row (capturing the
   previous score) immediately before the existing update, live-verified
   across two consecutive recalculations.

## 15. Final Delivery — Verification Output

```
$ npx tsc --noEmit / npm run lint / npm run build
All clean, zero errors, zero warnings, 14 routes stable

Route (app)                                 Size  First Load JS
├ ƒ /process                             6.38 kB         116 kB
(all other routes unchanged — no regression)

$ (full 18-migration clean-room run)
18/18 migrations applied cleanly
16 tables total (was 14 after Module 6)

$ (fuzzy matching against realistic typos)
"Acme DSP Logistic" → "Acme DSP Logistics" (0.85 similarity)
"Border Trucking" → "Border Line Trucking Co" (0.67 similarity)
"Random Unrelated Company XYZ" → 0 candidates (correct rejection)
"Jordn Reyes" → "Jordan Reyes" (0.67 similarity, contact matching)

$ (RLS isolation, second user session)
match_companies_by_name(..., first_user_id, ...) → 0 rows
entity_resolution_log → 0 rows
relationship_score_history → 0 rows

$ (relationship history preservation, 2 recalculations)
Row 1: score=62, previous_score=45
Row 2: score=71, previous_score=62
companies.ai_relationship_score → 71 (latest only, history intact)

$ (deterministic hint extraction, realistic transcript)
phones: ['(512) 555-0199', '512.555.0200']
dotNumbers: ['1234567']
emails: ['jordan@acmedsp.com']
emailDomains: ['acmedsp.com']
```

## 16. Process Note

This module's delivery documentation, CHANGELOG entry, and README status
had never been written despite the core pipeline being fully
implemented — discovered only when this session began work on Stage 0
and inventoried the actual repository state before proceeding (a step
that should have happened first, and initially didn't — see Section 14,
item 1). This document closes that gap retroactively for the original
8-stage pipeline as well as documenting this session's Stage 0 addition.

## Known Limitations

- **Section 18.1 signal 5 (AI fuzzy matching) is registered but not
  called.** `resolveEntities()` only runs the deterministic signals
  (phone, DOT, exact/fuzzy name, email domain). A company mentioned
  only by a nickname or a misspelling too large for trigram similarity
  (below 0.6) will not be caught until a live Anthropic API key is
  available to verify the `entity-resolution@1.0.0` prompt end-to-end.
- **`pg_trgm` similarity handles character-level typos well but not
  word-level omission.** "Lone Star" not matching "Lone Star Freight"
  (dropping one of three words) is expected trigram behavior, not a
  bug — worth knowing if match quality ever seems inconsistent between
  a misspelling and a shortened name.
- **The original 8-stage pipeline's AI-call paths (Call Processing,
  Email, Coaching) have never been exercised against a real Claude API
  response** — same category of gap as Module 6's own delivery flagged.
  Typed contracts, Zod schemas, and database write paths are verified;
  actual model output quality is not, pending a real API key.
- **Company-name matching only considers `companies.name`** — a company
  known by a DBA/trade name different from its legal name in Vanessa
  won't fuzzy-match on that alternate name. No `also_known_as` field
  exists yet; would be a small additive migration if this becomes a
  real problem.

**Next: Module 8 — Email Agent** (already partially implemented as part
of Module 7's Stage 3c per DL-013's architecture-review finding that the
frozen spec always intended inline email generation; Module 8, if still
needed as a dedicated module, would add a standalone send/tracking
surface on top of what already exists, not the underlying generation
logic).
