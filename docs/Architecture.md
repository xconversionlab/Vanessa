# Architecture.md

Living document. Kept in sync with the codebase per the Engineering Rules
in Master Spec Section 17 — any module that changes a flow described here
updates this file in the same delivery, not later.

## 1. Overall System Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                     VANESSA FRONTEND                        │
│              Next.js 15 · React · TypeScript                │
│            TailwindCSS · shadcn/ui · Vercel                 │
├─────────────────────────────────────────────────────────────┤
│                     SUPABASE LAYER                          │
│  Auth │ Postgres │ pgvector │ Storage │ Edge Functions      │
│  Row-Level Security │ Realtime │ Cron (pg_cron, Phase 2)    │
├─────────────────────────────────────────────────────────────┤
│                     AI LAYER                                │
│  Claude API (primary) │ Grok API (secondary/research)       │
│  Structured Output │ Embeddings │ Agent Orchestration        │
├─────────────────────────────────────────────────────────────┤
│                     AUTOMATION LAYER (Phase 2+)              │
│  n8n (Railway) │ Webhooks │ Scheduled Jobs │ Email (Resend) │
└─────────────────────────────────────────────────────────────┘
```

Source: Master Spec Section 2. Nothing here has changed since v1.1.0.

## 2. High-Level Component Diagram

```
                        ┌──────────────┐
                        │   Browser    │
                        │ (Chromebook, │
                        │  desktop,    │
                        │  mobile)     │
                        └──────┬───────┘
                               │ HTTPS
                               ▼
                    ┌─────────────────────┐
                    │   Next.js (Vercel)  │
                    │  App Router, RSC    │
                    │                     │
                    │  ┌───────────────┐  │
                    │  │ middleware.ts │  │ ── session refresh, route guard
                    │  └───────┬───────┘  │
                    │          ▼          │
                    │  ┌───────────────┐  │
                    │  │ Server Actions│  │ ── src/actions/*.ts
                    │  └───┬───────┬───┘  │
                    └──────┼───────┼──────┘
                            │       │
              ┌─────────────┘       └─────────────┐
              ▼                                    ▼
   ┌─────────────────────┐              ┌─────────────────────┐
   │      Supabase        │              │   AI Providers      │
   │  Postgres + pgvector │              │  Claude API (Sonnet) │
   │  Auth · Storage      │              │  Grok API (research)│
   │  RLS on every table  │              └─────────────────────┘
   └─────────────────────┘
              ▲
              │ (Phase 2+)
   ┌─────────────────────┐
   │  n8n (Railway)       │ ── scheduled jobs, change detection
   │  Resend (email)      │
   └─────────────────────┘
```

## 3. Module Relationships

Modules are additive layers over the same schema and action-return
contract (`ActionResult<T>`). Later modules depend on earlier ones;
earlier modules never depend on later ones.

```
Module 1 (Auth + Shell)
   │  provides: session, app shell, ActionResult<T>, Supabase clients
   ▼
Module 2 (Database Schema)
   │  provides: all 13 tables, RLS, search functions, Database types
   ▼
Module 3 (Companies)  ─────────────┐
   │  provides: Company CRUD,       │
   │  company profile UI            │
   ▼                                │
Module 4 (Contacts)                 │  Modules 3 & 4 both depend on
   │  provides: Contact CRUD,       │  Module 2's schema; Module 4's
   │  contact↔company linking       │  contact-company linking UI
   ▼                                │  depends on Module 3 existing
Module 5 (Lead Import)              │  (needs a company picker).
   │  depends on: Module 3 (writes  │
   │  companies), Module 4 (writes  │
   │  contacts)                     ◄┘
   ▼
Module 6 (AI Core — Claude client, prompt framework)
   │  depends on: nothing module-specific; consumed by 7-10
   ▼
Module 7 (Universal Processor)
   │  depends on: Module 3 (company entity), Module 4 (contact
   │  entity), Module 6 (AI core), Module 2 (interactions table)
   ▼
Module 8 (Email Agent) ── depends on 6, 7 — delivered
Module 9 (Sales Coach) ── depends on 6, 7 — delivered. Consumes Module
  7's Stage 3c coaching output as a read-only data source; introduces
  no new AI agent (DL-019: trend/pattern/progress analysis is
  deterministic statistical computation over already-scored data, not
  a new AI call — reserves the AI Core exclusively for genuinely
  probabilistic judgments, per Section 6's single-responsibility
  discipline)
Module 10 (Relationship Intelligence & Memory Engine) ── depends on
  2, 3, 4, 7 — delivered. Not in the Master Spec's original roadmap;
  inserted ahead of the originally-planned Module 10 (see below) as its
  actual prerequisite — a Pre-Call Brief is only as good as the
  relationship memory it draws on.
Module 11 (Lead Intelligence & Pre-Call Brief) ── depends on 3, 4, 6,
  10 — this is the Master Spec's originally-planned Module 10 ("Lead
  Research Agent & Pre-Call Brief"), delivered under its actual-sequence
  number after being deferred. Full roadmap reconciliation (every
  original module number mapped to its actual delivery number/status)
  is in `vanessa-master-spec.md` Section 12 and `docs/decision-log.md`
  DL-023 — this note is a pointer, not a duplicate of that record.
Module 12 (Universal Search & Command Center) ── depends on 2's search
  functions, 7, 9, 10, 11 — delivered. Originally planned as Module 11
  ("Universal Search" only); renumbered per DL-023. This delivery
  combined Universal Search with a deterministic Command Center
  dashboard, narrowing Module 13's remaining scope — see DL-027.
Module 13 (Sales Manager Agent) ── depends on all above — originally
  planned as Module 12 ("Dashboard + Sales Manager Agent"); renumbered
  per DL-023. Its dashboard-shell scope was delivered as part of Module
  12 (DL-027) — what remains is specifically the AI-generated daily
  brief (`daily_briefs` table, `daily-brief@1.0.0` prompt, both already
  provisioned by Modules 2/6, still unbuilt).
```

## 3a. Deterministic Analysis Layer (Module 9 pattern, reusable)

Module 9 introduces a pattern worth naming for future modules that
analyze accumulated AI-scored history rather than generate new AI
output: a **deterministic analysis layer** (`src/lib/coaching/trends.ts`,
`src/lib/coaching/patterns.ts`) — pure functions with no I/O, no AI
call, operating only on data an agent already wrote and validated.
This is architecturally distinct from the AI Core (Section 4 below):
the AI Core produces new judgments from context; a deterministic
analysis layer re-derives insight (trends, patterns, aggregates) from
judgments an agent already made and persisted. A future module facing
the same shape of problem — "summarize/aggregate/pattern-match over
already-AI-generated data" — should reach for this pattern before
reaching for a new `executeAgent()` call, per DL-019's reasoning.

## 4. AI Agent Interaction Flow (Design — implemented starting Module 6)

```
User pastes QUO transcript + summary in the Universal Processor (Module 7)
        │
        ▼
Server Action gathers context: company record, contact record,
last 5 interactions, active action items, prior promises
        │
        ▼
Prompt template (src/lib/ai/prompts/call-processing.ts) injects context
as structured XML blocks + the transcript/summary
        │
        ▼
Claude API call (src/lib/ai/claude.ts) — structured JSON output requested
        │
        ▼
Response parsed → validated against CallProcessingResult shape (Zod)
        │
        ├── interactions row written directly (owned by this workflow step)
        ├── action_items rows written directly
        └── company/contact updates written as PROPOSALS to
            interactions.ai_company_updates / ai_contact_updates
            (never directly to companies/contacts — see DL-001)
        │
        ▼
User reviews proposed updates in the Universal Processor's results tab
        │
        ▼
On approval: companies/contacts fact columns updated, data_source set
        │
        ▼
Fire-and-forget (non-blocking): Email Agent, Coaching Agent triggered
        │
        ▼
ai_confidence_meta written alongside every AI-owned column group
(confidence, prompt_version, model_version, generated_at — DL-002)
```

Full per-agent detail: `docs/AI-Agents.md`.

## 5. The Universal Processing Contract (Implemented — Module 7)

This is the permanent, canonical contract for every ingestion pipeline
in Vanessa — not just call transcripts. Every future ingestion feature
(meeting notes, emails, documents, a future audio-upload path) MUST
implement these same 8 stages, in this order, reusing the same
primitives (`executeAgent()`, the proposal-then-approve pattern, the
audit trail). This section is binding, not descriptive — a future
ingestion pipeline that skips a stage or bypasses `executeAgent()` is a
spec violation, not a design choice.

### Contract Definition

**Input**: transcript (required, non-empty text), summary (optional
text), `company_id` (required, must belong to the calling user),
`contact_id` (optional, must belong to the calling user if provided),
`channel` (defaults to `'call'`), `occurred_at` (defaults to now),
recording URL (reserved field, not yet consumed — see Future
Extensibility).

**Validation**: Zod-validates the input shape; separately verifies
ownership of `company_id`/`contact_id` via RLS-scoped queries (a company
ID that doesn't belong to the caller returns `NOT_FOUND`, not a
generic error, so ownership failures aren't distinguishable from
not-existing — no information leak). Invalid input is rejected before
Stage 2 ever runs.

**Processing stages**:

```
Stage 1 — Validate Input
  Transcript non-empty, summary optional, company_id/contact_id
  ownership confirmed via RLS. Reject with a clear ActionResult error
  on any failure — nothing downstream ever runs on invalid input.

Stage 2 — Context Builder
  Load: company record, contact record (if any), last 5 interactions,
  active action items, prior promises made/received, pain points
  already on file. Built via Module 6's context-builder.ts functions —
  every ingestion pipeline reuses these, never re-implements its own
  XML-context formatting.

Stage 3 — AI Execution (via Module 6's executeAgent() — no direct
  Claude/Grok calls, ever)
  3a. Call Analysis (Call Processing Agent) — required, blocking.
      Extracts CRM notes, pain points, buying signals, objections,
      promises, action items, and proposed company/contact updates.
  3b. Relationship Agent — deterministic (not an LLM call), runs after
      3a succeeds, recomputes company/contact relationship scores from
      accumulated history.
  3c. Email Agent + Coaching Agent — fire concurrently after 3a
      succeeds (both depend on 3a's output, neither depends on the
      other). Non-blocking relative to the user seeing Stage 3a's
      results — Section 17.2's "workflow first" means a 3c failure
      never invalidates 3a's already-saved work.

Stage 4 — Validation
  Every AI response validated against its Zod schema before any
  database write (Module 6's executeAgent() enforces this
  automatically — a pipeline cannot accidentally skip it). Malformed
  output is rejected, logged to the audit trail, and surfaced to the
  user; never silently written.

Stage 5 — Database Update
  Direct writes (owned by this processing step, not subject to
  approval): the `interactions` row itself, `action_items` rows,
  `emails` rows (as drafts), `coaching_scores`/`coaching_summaries`
  rows.
  Proposal writes (DL-001 — require explicit user approval before
  becoming fact): company/contact field updates land in
  `interactions.ai_company_updates`/`ai_contact_updates` only. A
  separate action (`approveCompanyUpdates`/`approveContactUpdates`)
  applies them to the fact tables on explicit user confirmation.
  Relationship scores (Stage 3b) ARE written directly — they are
  AI-owned inference columns (`ai_relationship_score`), not fact
  columns, so DL-001's approval gate does not apply to them (the gate
  is specifically about protecting verified facts like DOT number or
  fleet size from silent AI overwrite).

Stage 6 — Deliverables
  CRM notes, follow-up email variants, coaching report, action items,
  and the next-best-action recommendation are all produced by Stage 3
  and persisted in Stage 5 — Stage 6 is the UI's presentation of that
  already-durable data, not a separate processing step that could lose
  work if the user closes the tab.

Stage 7 — Audit
  Every AI call's execution time, cost, prompt version, model, and
  confidence is already recorded by executeAgent() (Module 6) into
  `ai_requests` — Stage 7 is "already done" by construction, not a
  separate step this module implements. The Universal Processor's
  audit viewer (UI) queries `ai_requests` filtered by
  `interaction_id`.

Stage 8 — Completion
  Returns ONE structured ActionResult<ProcessCallResult> to the caller,
  containing the interaction row, all Stage 3 outputs, and a per-stage
  status list. A partial failure (e.g. 3a succeeded, 3c failed) is
  still a "success" at the ActionResult level — the interaction was
  processed and saved; the failure is reported per-stage inside the
  result, not as a top-level action failure. Nothing is ever left as
  orphaned partial state without a corresponding audit/error record.
```

**Relationship updates**: the accumulation layer described in
`docs/AI-Agents.md` Agent 5 — every successful Stage 3a run triggers a
deterministic recalculation, not an LLM call.

**Error recovery**: because Stage 5's direct writes (interactions,
action_items) happen independently of Stage 3c's optional agents, a
failure in email/coaching generation never loses the transcript
processing work. The interaction row is the durable anchor — it exists
and is queryable even if every AI-derived field on it is null because
every agent failed. A user can always see "this call was logged" even
in the worst-case AI outage.

**Retry strategy**: transport-level retry (exponential backoff, 3
attempts) is Module 6's responsibility, already applied to every
`executeAgent()` call. Pipeline-level retry (re-running Stage 3 for an
interaction where it failed) is a distinct, coarser retry the UI exposes
as an explicit "Retry processing" action — never automatic, since
retrying an AI call has a real cost.

**Background processing**: Phase 1's `processCall()` is a single
synchronous Server Action call (matching Module 6's documented
Phase-1-has-no-job-queue limitation). Stage 3c's concurrent (not
sequential) execution is the Phase-1 approximation of "background" —
true fire-and-forget background execution that returns before Stage 3c
completes is a Phase 2 n8n integration point, reserved but not built.

**Notifications**: none in Phase 1 (no notification infrastructure
exists yet) — the UI's own results view is the only notification
surface. Reserved extension point for Phase 2.

**Completion events**: none published to an event bus in Phase 1 (no
event infrastructure exists) — `revalidatePath()` calls on the relevant
routes are Phase 1's mechanism for the UI to reflect newly-written data.

**Future extensibility**: this contract is deliberately generic over
"what kind of context got ingested." A future document-ingestion
pipeline would: (1) validate the document instead of a transcript, (2)
build the same kind of context (company/contact/history), (3) call a
DIFFERENT registered prompt through the same `executeAgent()`, (4)
validate with a document-specific Zod schema, (5) write to the same
`interactions` table with a different `channel` value, (6-8) unchanged.
The recording-URL input field is reserved now for exactly this: a
future audio-ingestion pipeline attaches a URL Stage 2 can reference,
without needing a contract change.

### Implementation

`src/lib/process/universal-processor.ts` — the service implementing all
8 stages. `src/actions/process.ts` — the Server Action wrapping it
(`processCall()`, plus `approveCompanyUpdates()`/`approveContactUpdates()`
for the Stage 5 approval gate). `src/app/(app)/process/page.tsx` — the
UI. Full detail: `docs/module-7-delivery.md`.

## 6. Authentication Flow (Implemented — Module 1)

```
Sign up ──► Supabase Auth creates auth.users row ──► confirmation email
   (email confirmation required by default; user_metadata.full_name set)

Confirm ──► /callback exchanges code for session ──► redirect to /dashboard

Log in ──► loginAction() validates via Zod ──► supabase.auth.signInWithPassword
   ──► session cookie set ──► redirect to intended route (or /dashboard)

Every request ──► middleware.ts refreshes session, redirects unauthenticated
   requests to /login before any (app) route renders
   ──► (app)/layout.tsx re-checks server-side (defense in depth)

Log out ──► logoutAction() ──► supabase.auth.signOut() ──► redirect to /login
```

## 7. Request Lifecycle

```
Browser
  │
  ├─ Server Component render (default): fetches via createClient()
  │  (server.ts) directly in the component — no API round trip
  │
  └─ Client Component interaction (form submit, button click):
       │
       ▼
     Server Action invoked (src/actions/*.ts)
       │
       ├─ 1. Zod validation of input
       ├─ 2. Supabase client re-derives session from cookies
       │     (never trusts client-supplied user_id)
       ├─ 3. Query/mutation executed — RLS enforces row ownership
       │     regardless of what the action's own logic assumes
       ├─ 4. (AI-touching actions only) prompt built, Claude called,
       │     response parsed and validated
       └─ 5. ActionResult<T> returned to the client
       │
       ▼
     Client updates UI from the discriminated union (success/error)
```

## 8. Search Architecture

Two complementary search paths, both defined in Module 2's schema:

- **Full-text (`universal_search()`)** — generated `tsvector` columns
  (weighted: name > city/state > notes/AI summary) on `companies`,
  `contacts`, `interactions`, combined via a ranked `UNION ALL` across
  all three, GIN-indexed. This is the primary path for Module 11's
  Universal Search page — fast, exact/near-exact keyword matching.
- **Fuzzy name matching (`pg_trgm`)** — trigram GIN indexes on company
  and contact names, used by entity-matching in the Universal Processor
  (Module 7) so "Acme Logisitcs" (typo) still finds "Acme Logistics".
- **Semantic (`search_interactions()` + pgvector)** — cosine-similarity
  search over interaction embeddings, generated by the Call Processing
  Agent (Module 7) and Lead Research Agent (Module 10). Used for
  "what did this company say about X" style queries where the exact
  keyword isn't known — a later refinement layered onto Module 11's
  keyword results, not a Phase 1 primary path.

Both paths are `SECURITY INVOKER` Postgres functions — they run under
the calling session's RLS, so a function-level bug can't leak
cross-user data even if the `search_user_id` parameter is wrong.

## 9. Database Relationship Overview

```
auth.users (Supabase-managed)
    │ 1:N (user_id FK, every table)
    ▼
companies ──┬── 1:N ── contacts (primary_company_id)
            │            │
            │            └── N:M ── contact_companies ── companies
            │                        (relationship history across
            │                         company changes)
            │
            ├── 1:N ── interactions (company_id, nullable — survives
            │           company deletion via ON DELETE SET NULL)
            │             │
            │             ├── 1:N ── action_items (interaction_id)
            │             ├── 1:N ── emails (interaction_id)
            │             ├── 1:N ── coaching_scores (interaction_id)
            │             ├── 1:1 ── coaching_summaries (interaction_id)
            │             └── 1:1 ── embeddings.interactions
            │
            ├── 1:N ── action_items (company_id, nullable)
            ├── 1:N ── emails (company_id, nullable)
            ├── 1:1 ── embeddings.companies
            └── (patterns, daily_briefs, lead_imports are user-scoped,
                 not company-scoped — they aggregate across companies)
```

Full column-level detail: `docs/Database.md`.

## 10. Deployment Topology

```
┌───────────────┐      ┌──────────────────┐      ┌─────────────────┐
│   Vercel       │      │    Supabase       │      │    Railway       │
│  (Next.js app, │◄────►│  Postgres+pgvector│      │  n8n (Phase 2+)  │
│  Edge + Node   │      │  Auth, Storage    │◄────►│  workflows        │
│  runtimes)     │      │  RLS enforced     │      └─────────────────┘
└───────┬────────┘      └──────────────────┘
        │
        ▼
┌───────────────┐      ┌──────────────────┐
│  Resend        │      │  Claude / Grok    │
│  (transactional│      │  APIs (server-    │
│  email)        │      │  side only calls) │
└───────────────┘      └──────────────────┘
```

Full setup steps: `docs/Deployment.md`.
