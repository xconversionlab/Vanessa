# API.md

Vanessa's data layer is Server Actions, not a REST API (Master Spec
Section 7 — "All data mutations go through Next.js Server Actions"). This
document covers both: the Server Action contract (the real API surface
for the frontend) and the small set of genuine HTTP endpoints (webhooks
and cron only).

## Why Server Actions, Not REST

Server Actions run server-side, are called like normal async functions
from Client Components, and get automatic CSRF protection from Next.js.
There is no public REST surface to version, document with OpenAPI, or
secure against arbitrary external callers in Phase 1 — the only caller
is Vanessa's own frontend, authenticated via the same cookie session
used everywhere else. Phase 3's "API" roadmap item (Master Spec Section
16) is exactly the point where a real external-facing REST/GraphQL layer
gets added on top of this — not a retrofit, an addition.

## Server Action Contract (applies to every action, every module)

- **Authentication**: every action calls `createClient()`
  (`src/lib/supabase/server.ts`), which re-derives the session from
  request cookies. No action trusts a client-supplied user ID.
- **Validation**: every action's input is parsed with a Zod schema
  (`src/lib/validators/*.ts`) before touching the database. Validation
  failure returns `{ success: false, code: "VALIDATION_ERROR" }` — never
  a thrown exception the client has to catch.
- **Response format**: every action returns
  `ActionResult<T> = { success: true; data: T } | { success: false; error: string; code: ErrorCode }`
  (`src/lib/utils/errors.ts`, Module 1). `error` is always a user-safe
  message; internal error detail is never forwarded to the client.
- **Error codes**: `UNAUTHORIZED | NOT_FOUND | VALIDATION_ERROR |
  AI_ERROR | DATABASE_ERROR | RATE_LIMIT | UNKNOWN`.
- **Rate limiting**: AI-touching actions (Module 6+) enforce a
  per-user concurrent-call cap (Master Spec Section 9.5, max 10
  concurrent); import actions (Module 5) cap at 1000 rows; email sends
  (Module 8) cap at 50/day.

## Delivered Server Actions

### Module 1 — `src/actions/auth.ts`

| Action | Purpose | Auth | Validation |
|---|---|---|---|
| `signUpAction(input)` | Create account | None (pre-auth) | `signUpSchema` |
| `loginAction(input)` | Start session | None (pre-auth) | `loginSchema` |
| `logoutAction()` | End session | Session required | — |
| `getCurrentUserAction()` | Fetch current user | Session required | — |

### Module 3 — `src/actions/companies.ts`

| Action | Purpose | Auth | Validation |
|---|---|---|---|
| `getCompanies(filters)` | List companies, filtered | Session required | `companyFiltersSchema` |
| `getCompany(id)` | Fetch one company + relations | Session required | `z.string().uuid()` |
| `createCompany(input)` | Create a company | Session required | `companyCreateSchema` |
| `updateCompany(id, input)` | Update a company | Session required | `companyUpdateSchema` |
| `deleteCompany(id)` | Soft-delete (`is_active=false`) | Session required | `z.string().uuid()` |

Every one of these returns `ActionResult<T>` and relies on RLS as the
real enforcement boundary — even if a Server Action's own logic had a
bug and queried without a `user_id` filter, Postgres would still refuse
to return another user's row (proven live in Module 2's delivery).

### Module 4 — `src/actions/contacts.ts`

| Action | Purpose | Auth | Validation |
|---|---|---|---|
| `getContacts(filters)` | List contacts, filtered | Session required | `contactFiltersSchema` |
| `getContact(id)` | Fetch one contact + company history | Session required | `z.string().uuid()` |
| `createContact(input)` | Create a contact, optionally linked to a company | Session required | `contactCreateSchema` |
| `updateContact(id, input)` | Update a contact | Session required | `contactUpdateSchema` |
| `deleteContact(id)` | Soft-delete (`is_active=false`) | Session required | `z.string().uuid()` |
| `linkContactToCompany(contactId, companyId, roleAtCompany?)` | Move a contact's current company, preserving history | Session required | `linkContactSchema` |

`linkContactToCompany` is the one action in this module with real
side-effecting logic beyond a single-table write: it marks the contact's
previous `contact_companies` row `is_current = false` with `ended_at`
set, then upserts the new company's row `is_current = true` — the
mechanism behind Master Spec's "if the contact changes companies, the
relationship stays." `createContact`/`updateContact` call this same
logic internally when a `company_id` is part of their input, so there is
one implementation of the link-preserving behavior, not two (Development-
Guide.md's "prefer composition over duplication").

### Module 5 — `src/actions/import.ts`

| Action | Purpose | Auth | Validation |
|---|---|---|---|
| `parseImportFile(formData)` | Upload + parse a CSV, persist parsed rows | Session required | File size/row-count checks in `parseCsv` |
| `getPendingImports()` | List import history (audit log) | Session required | — |
| `executeImport(importId, mapping)` | Apply a column mapping and bulk-create companies | Session required | `columnMappingSchema`, then per-row `importRowSchema` |
| `rollbackImport(importId)` | Soft-delete every company a given import created | Session required | `importIdSchema` |

Unlike every other action in this document, `executeImport` does not
follow the "validate once, then write" shape — it validates and writes
per row, so one invalid or duplicate row never blocks the rows around
it. Every row is counted in exactly one of `imported`/`skipped`/`errors`
(never silently dropped); the full per-row reasoning is persisted to
`lead_imports.errors` for audit purposes, not just returned to the
caller. Design rationale and the full Data Integrity Review behind this
action's behavior: `docs/decision-log.md` DL-010.

`parseImportFile` and `executeImport` are a genuinely two-call flow with
server-persisted state in between (`lead_imports.parsed_rows`) — see
`docs/module-5-delivery.md` Section 6.1 for why that state lives in
Postgres rather than Supabase Storage.

### Module 6 — AI Core (`src/lib/ai/`, not a Server Action file)

Module 6 has no Server Actions of its own — it's the infrastructure
layer every later module's actions call into. Its public surface is
`executeAgent()` (`src/lib/ai/agent.ts`), documented in full in
`docs/AI-Agents.md`'s shared-contract section, not repeated here.

### Module 7 — `src/actions/process.ts`

| Action | Purpose | Auth | Validation |
|---|---|---|---|
| `processCall(input)` | Run the full Universal Processing Contract (Stages 0-8) on a transcript | Session required | `processCallSchema`; `company_id`/`contact_id` ownership re-verified via RLS-scoped query |
| `approveCompanyUpdates(interactionId)` | Apply an interaction's proposed company field updates (DL-001) | Session required | `interactionIdSchema`; whitelisted field set only |
| `approveContactUpdates(interactionId)` | Apply an interaction's proposed contact field updates (DL-001) | Session required | `interactionIdSchema`; whitelisted field set only |
| `resolveEntities(transcript, summary)` | Stage 0: detect company/contact from raw text before processing (Master Spec Section 18) | Session required | Transcript length check |

`processCall` orchestrates three AI calls per run (Call Processing
required/blocking; Email + Coaching fire concurrently after Call
Processing succeeds, per DL-013's performance review) but returns ONE
`ActionResult<ProcessCallResult>` — a partial failure (e.g. Coaching's
AI call times out) is still a top-level success, with the per-stage
outcome reported inside the result (`stages: StageStatus[]`), never
silently hidden and never failing the whole action for one optional
stage's failure.

`approveCompanyUpdates`/`approveContactUpdates` are the DL-001 approval
gate made concrete: `processCall` never writes AI-proposed company/
contact facts directly — it stores them on the interaction row
(`ai_company_updates`/`ai_contact_updates`), and these two actions are
the only path by which a user's explicit approval turns a proposal into
a written fact. Both apply an explicit field whitelist — an AI proposal
containing an unexpected key is silently ignored for that key, not
partially trusted.

`resolveEntities` is Stage 0 of the Universal Processing Contract
(Master Spec Section 18) — deterministic signal extraction (phone, DOT
number, email domain) run against the transcript/summary text, then
`matchCompany()`/`matchContact()` (`src/lib/entity-resolution/`).
Returns candidates for the UI to auto-fill or present as choices; never
creates anything itself. See `docs/AI-Agents.md`'s Entity Resolution
section for the full signal-priority and confidence-threshold contract.

### Module 8 — `src/actions/email.ts`

| Action | Purpose | Auth | Validation |
|---|---|---|---|
| `createEmailDraft(input)` | Create a draft email | Session required | `emailDraftSchema`; HTML sanitized before storage |
| `updateEmailDraft(id, input)` | Edit a draft (drafts only — queued/sent are immutable) | Session required | `emailDraftSchema.partial()` |
| `generateEmailDraft(input)` | AI-generate one email of a specified type | Session required | `generateEmailSchema` |
| `applyEmailTemplate(templateId, companyId, contactId?)` | Resolves and substitutes the 5 supported variables into a template, returns `{subject, body}` for the composer to load (added during DL-017's audit — was built but not wired to the UI in the original delivery) | Session required | `templateIdSchema`, `companyIdSchema` |
| `approveAndQueueEmail(id, scheduledAt?)` | The approval gate: creates the Interaction timeline entry, moves draft→queued, enqueues for send | Session required | `emailIdSchema`; status must be `draft` |
| `cancelQueuedEmail(id)` | Cancel a queued (not-yet-sent) email | Session required | status must be `queued` |
| `runEmailQueue()` | Manually trigger queue processing for the current user | Session required | — |
| `getEmailTemplates()` / `createEmailTemplate` / `updateEmailTemplate` / `deleteEmailTemplate` / `duplicateEmailTemplate` | Template CRUD | Session required | `emailTemplateSchema` |
| `searchEmails(filters)` | Search by subject/recipient/company/contact/template/date/status/provider | Session required | `emailSearchSchema` |
| `getEmailAnalytics()` | Sent/delivered/open/click/bounce/reply rates, time to reply | Session required | — |

`approveAndQueueEmail` is the pipeline's approval gate made concrete —
mirrors Module 7's `approveCompanyUpdates`/DL-001 pattern: nothing is
"real" (visible on the timeline, eligible to actually send) until this
one action runs. It creates exactly one `interactions` row
(`channel = 'email'`) per approved email — "every email is an
Interaction" (DL-015) implemented as a single write here, not a
parallel timeline to keep in sync.

Queue processing itself (`src/lib/email/queue.ts`'s `processEmailQueue`)
is not a Server Action — it's called by `runEmailQueue()` for manual/
on-demand processing and by the cron route below for the scheduled
path, so there's one implementation of the claim→send→retry logic,
not two.

### Module 9 — `src/actions/coaching.ts`

| Action | Purpose | Auth | Validation |
|---|---|---|---|
| `getCoachingDashboard()` | Overall stats, trend direction, evidence-based patterns, active goals, recent reports | Session required | — |
| `getCoachingHistory(filters)` | Paginated, searchable, filterable coaching report list | Session required | `coachingSearchSchema` |
| `getCoachingDetail(interactionId)` | One full scorecard + personal-improvement comparison to the previous call | Session required | `interactionIdSchema` |
| `getCoachingProgress(granularity)` | Weekly/monthly score averages | Session required | — |
| `listCoachingGoals()` / `createCoachingGoal` / `updateCoachingGoalStatus` | Goal Tracking CRUD | Session required | `coachingGoalSchema` |

This module is **read-only against `coaching_scores`/`coaching_summaries`**
— both are written exclusively by Module 7's Universal Processing Stage
3c; nothing in `coaching.ts` ever inserts or updates either table. The
one write path (`coaching_goals`) is unrelated to AI scoring — a user
setting a personal target doesn't touch `executeAgent()` or any prompt.

All trend/pattern/progress computation (`src/lib/coaching/{trends,
patterns}.ts`) is pure, deterministic, and reused without duplication in
every action above that needs it — no new AI agent, per DL-019's
Coaching Architecture Review.

**Known gap, recorded not hidden**: this module's scorecard displays
the real 9 coaching dimensions the shipped `coaching@1.0.0` agent
actually scores (`energy, confidence, listening, discovery, rapport,
empathy, questions, closing, professionalism`) — not the 12-dimension
list Module 9's own instructions described, which included four
dimensions (Objection Handling, Value Communication, Call Structure,
Follow-up Quality) no existing agent scores. See DL-019 for the full
reasoning and the recommended (not yet implemented) `coaching@2.0.0`
follow-up.

### Module 10 — `src/actions/memory.ts`

| Action | Purpose | Auth | Validation |
|---|---|---|---|
| `getRelationshipDashboard(companyId)` | Score/trend/communication frequency/outstanding promises/follow-ups/signals/objections/decision makers | Session required | `companyIdSchema` |
| `getRelationshipTimeline(companyId, page?, pageSize?)` | Unified chronological timeline (interactions + fact changes + score changes + emails + coaching) | Session required | `companyIdSchema` |
| `getContactTimeline(contactId, page?, pageSize?)` | Same timeline, contact-scoped | Session required | `contactIdSchema` |
| `searchRelationshipMemory(filters)` | Full-text search over accumulated interaction history | Session required | `relationshipSearchSchema` |
| `listPromises(companyId?, status?)` / `updatePromiseStatus(id, status)` | Promise/Commitment Tracking | Session required | `promiseStatusSchema` |
| `getFactHistory(companyId)` | Raw fact-change log for one company | Session required | `companyIdSchema` |
| `getMemoryInsights()` | 5 deterministic, evidence-based insights | Session required | — |

`getRelationshipTimeline` and `getContactTimeline` share one internal
implementation (`buildTimeline()`, scoped by company or contact) rather
than duplicating the timeline-merge logic — see
`docs/module-10-delivery.md` for why.

**This module is read-only against `interactions`/
`relationship_score_history`** (written exclusively by Module 7's
pipeline). Its only writes are: `promises.status` (an explicit user
action, `updatePromiseStatus`), and two small additive hooks inside
Module 7's own `approveCompanyUpdates`/`approveContactUpdates` that
write `fact_change_log` rows immediately before those actions' existing
updates — see `docs/decision-log.md` DL-021 for the full reasoning on
why this module touches that file at all.

### Module 11 — `src/actions/lead-intelligence.ts`

This is the Master Spec's originally-planned Module 10 ("Lead Research
Agent & Pre-Call Brief"), delivered under its actual-sequence number —
see `vanessa-master-spec.md` Section 12 and `docs/decision-log.md`
DL-023.

| Action | Purpose | Auth | Validation |
|---|---|---|---|
| `getLeadIntelligenceDashboard()` | Every company, ranked by deterministic Priority score | Session required | — |
| `searchLeads(filters)` | Search by company, DOT, phone, location, keyword, priority | Session required | `leadSearchSchema` |
| `researchCompany(companyId, forceRefresh?)` | Runs the Lead Research agent; caches results for 7 days unless forced | Session required | `companyIdSchema` |
| `getPreCallBrief(companyId, contactId?)` | Runs the Pre-Call Brief agent — always fresh, never cached (DL-024) | Session required | `companyIdSchema`, `contactIdSchema` |

**Both agents reuse the AI Core's `executeAgent()`** with prompt IDs
already registered by Module 6 (`lead-research@1.0.0`,
`pre-call-brief@1.0.0`) — no new AI infrastructure. `researchCompany`
reuses the Universal Processing Contract's approval workflow with
**zero changes to Module 7**: proposed fact changes (`fleet_size`,
`owner_name`) are carried by a lightweight `interactions` row
(`channel = 'note'`, `source = 'ai_research'`), and the completely
unmodified `approveCompanyUpdates` applies them exactly as it already
does for call-processing proposals — live-verified end-to-end, not
assumed (DL-025). AI-owned inference columns
(`ai_opportunity_score`, `ai_suggested_opener`, `ai_likely_objections`,
etc.) update directly, same as `ai_relationship_score` already does.

`getPreCallBrief` reuses Module 10's Relationship Memory
(`getRelationshipDashboard`) as a read dependency for outstanding
promises/follow-ups/relationship trend — not duplicated.

Lead Score / Urgency / Priority (`src/lib/lead-intelligence/scoring.ts`)
are deterministic, not AI-generated — pure functions combining
already-scored AI signals with accumulated evidence, each returning its
own explanation string.

### Module 12 — `src/actions/search.ts`

| Action | Purpose | Auth | Validation |
|---|---|---|---|
| `universalSearch(input)` | Full-text search across 8 result types via the extended `universal_search()` RPC | Session required | `universalSearchSchema` |
| `getSearchHistory()` | Most recent 20 queries | Session required | — |
| `listSavedSearches()` / `createSavedSearch` / `deleteSavedSearch` | Saved Searches CRUD | Session required | `savedSearchSchema` |
| `getCommandCenterData()` | The `/dashboard` landing page's data — 7 deterministic sections | Session required | — |
| `updateActionItemStatus(id, status)` | Follow-up status transitions (Action Center, v1.0 final phase) — sets `completed_at` on completion | Session required | uuid + enum whitelist |
| `getPipelineSummary()` | Company counts per lead stage — pure aggregation, zero AI (v1.0 final phase) | Session required | — |

**Never calls `executeAgent()`** — both `universalSearch` and
`getCommandCenterData` are pure Postgres queries over already-scored
data, so search and the dashboard stay useful even when AI services
are unavailable (this delivery's explicit requirement). Search history
is recorded best-effort inside `universalSearch` itself (a failed
history write never blocks the search result).

### Module 13 — `src/actions/daily-brief.ts`

| Action | Purpose | Auth | Validation |
|---|---|---|---|
| `getTodaysBrief()` | Today's stored brief, or `null` if not yet generated | Session required | — |
| `generateDailyBrief()` | Sales Manager Agent — one `executeAgent()` call (`daily-brief@1.0.0`), context reused from `getCommandCenterData()` + `getLeadIntelligenceDashboard()`, deterministic stats via `count` queries; upserted on `(user_id, brief_date)` so regenerating replaces the day's brief | Session required | `dailyBriefResultSchema` (output) |

The brief is a **synthesis-only** agent: the prompt forbids inventing
companies, numbers, or changes not present in the deterministic
context, and the output schema rejects negative stats and partial
priority objects before anything persists.

### Module 8 — API Routes

| Route | Purpose | Auth |
|---|---|---|
| `POST /api/webhooks/resend` | Resend delivery/open/click/bounce/etc. events | Svix signature verification (no user session — this is the one legitimately unauthenticated route in the app) |
| `GET /api/cron/process-email-queue` | Vercel Cron trigger, processes every user's pending queue (5-minute schedule, `vercel.json`) | `CRON_SECRET` bearer token |

Both use `createAdminClient()` (service role, bypasses RLS) — the only
two places in the codebase that do, per `admin.ts`'s own documented
scope ("Vercel Cron routes... Webhook handlers... verifying a
third-party signature rather than a user session"). Tenant scoping is
re-established in application logic: the webhook handler looks up the
email's `user_id` from its `provider_message_id` before any write; the
cron route processes one `user_id` at a time, never a cross-user batch
query.



These are the only genuine HTTP endpoints in the app — everything else is
a Server Action.

### `GET /callback` (Module 1)
- **Purpose**: Supabase email-confirmation / magic-link redirect target.
- **Auth**: none required (this route establishes the session).
- **Validation**: `code` query param exchanged via
  `supabase.auth.exchangeCodeForSession()`; failure redirects to
  `/login?error=auth_callback_failed`, never throws to the browser.
- **Response**: HTTP redirect, no JSON body.
- **Rate limiting**: none (Supabase's own auth rate limits apply
  upstream).

### `POST /api/webhooks/resend` (Module 8)
- **Purpose**: email delivered/opened/clicked/bounced/complained/
  deferred/sent event ingestion — the source of `email_events` rows and
  `emails.status` transitions.
- **Auth**: Svix signature verification (Resend's webhooks are
  Svix-signed) — not a user session; a request missing or failing
  signature verification is rejected (`400`/`401`) before any database
  access. Live-verified against valid, tampered-payload, and
  wrong-secret scenarios (DL-016).
- **Validation**: signature checked first; unrecognized event shapes or
  messages with no matching `emails.provider_message_id` are
  acknowledged (`200`) but not processed, so Resend doesn't retry
  indefinitely on something that will never resolve.
- **Response**: `200 OK` JSON `{ received, processed }` on success;
  `401` on bad signature; `500` if `RESEND_WEBHOOK_SECRET` isn't
  configured.
- **Rate limiting**: not applicable (inbound, provider-triggered).

### `GET /api/cron/process-email-queue` (Module 8)
- **Purpose**: processes every user's pending `email_queue` rows —
  claims atomically, sends via the provider abstraction, updates status,
  schedules retries with exponential backoff, or dead-letters after
  `max_attempts`. Scheduled every 5 minutes (`vercel.json`).
- **Auth**: `Authorization: Bearer <CRON_SECRET>` header.
- **Validation**: none beyond the secret check (no body).
- **Response**: `200` with per-user processing results; `401` if the
  secret doesn't match.
- **Rate limiting**: each user's own daily sending limit
  (`count_emails_sent_today()`, 200/day) is enforced inside
  `processEmailQueue` before claiming any rows — the cron schedule
  itself is not the rate limit, the per-user budget is.

### `POST /api/webhooks/n8n` (planned, Phase 2)
- **Purpose**: n8n workflow callbacks (e.g. change-detection results).
- **Auth**: shared-secret header (`N8N_WEBHOOK_SECRET`), compared with a
  constant-time check.
- **Validation**: Zod schema per callback type.
- **Response**: `ActionResult`-shaped JSON body.
- **Rate limiting**: none (trusted internal caller).

## API Routes (Webhooks & Cron)

### `GET /api/cron/morning-brief` (planned, Module 12)
- **Purpose**: triggers the Sales Manager Agent daily.
- **Auth**: `Authorization: Bearer <CRON_SECRET>` header, checked
  against `process.env.CRON_SECRET`; not a user session (uses the admin
  Supabase client, `src/lib/supabase/admin.ts`, per its documented
  server-only use case).
- **Validation**: none beyond the secret check (no body).
- **Response**: `200` with a summary count, `401` if the secret doesn't
  match.
- **Rate limiting**: Vercel's cron scheduler itself is the rate limit
  (once daily) — no additional app-level limiting needed.

## Error Response Shape (all HTTP routes)

```json
{ "error": "human-readable message", "code": "UNAUTHORIZED" }
```

Mirrors the Server Action `ActionResult` failure shape so client-side
error handling is uniform regardless of which layer produced the error.
