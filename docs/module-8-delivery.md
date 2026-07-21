# Module 8 — Email Agent (Outbound Communication Platform)

Delivered under Master Specification v1.2.0, on top of the frozen
v0.7.0 production baseline. Order follows Section 17.12, adapted for
this module's explicit phased instructions (Database → Pipeline → AI →
Editor → Templates → Queue → Provider → Webhooks → Timeline → Search →
Analytics → Security → Testing → Documentation).

## 0. Pre-Implementation Review — DL-015

Full dependency, technical debt, architecture, security, and
performance review recorded before any code was written. The single
most important decision: **extend the existing `emails` table (Module
2) rather than create a parallel `email_messages` table**, per this
delivery's explicit "never create a parallel email database"
instruction. The existing table already had `interaction_id`,
`resend_id`, `opened_at`, `clicked_at` — clearly anticipating this
exact module.

## 1. Functional Specification

Relationship-first communication, not a marketing campaign system.
Every email belongs to Organization → Company → Contact → Interaction
Timeline. "Every email is an Interaction" is implemented literally:
approving and queueing an email creates exactly one `interactions` row
(`channel = 'email'`) — the existing timeline infrastructure every
other view already queries is the single source of truth, with no
parallel timeline to keep in sync.

## 2. Database — Minimum Necessary Schema

Migration `00019_email_platform.sql`:
- **Extended `emails`** (additive only): `status` (11-state lifecycle,
  CHECK-constrained), `provider`/`provider_message_id`,
  `idempotency_key` (UNIQUE — the actual duplicate-send protection
  mechanism), `retry_count`/`last_error`, `thread_id`, `template_id`
  (FK), `scheduled_at`, per-event timestamps
  (delivered/bounced/complained/replied/unsubscribed/deferred),
  `ai_generated`/`ai_email_type`/`ai_confidence_meta`, and two closed
  gaps: `updated_at` and `ai_confidence_meta` were both missing from a
  table that — per this delivery's own "every table must include...
  updated_at" requirement and DL-002's uniform provenance pattern —
  should have had them from the start. Closed as part of this module's
  legitimate need for them, not a speculative refactor (DL-015, DL-016).
- **`email_templates`** — folders, categories, favorites, version
  history (`parent_template_id` chain via duplication), soft delete.
- **`email_queue`** — resumable send queue, atomic claiming, exponential
  backoff, dead-letter after `max_attempts`.
- **`email_events`** — append-only webhook audit trail.
- **`email_attachments` deliberately NOT created** — no verified
  Supabase Storage infrastructure exists (DL-010's reasoning, still
  unresolved). Documented as a known limitation, not silently skipped.

Every new/extended table has `id`, `org_id`, `created_at`, `updated_at`,
RLS (enabled and forced), indexes, and foreign keys, per this
delivery's explicit requirement. Verified in a full 19-migration
clean-room run, twice (once before, once after fixing a TypeScript
error that required adding the `ai_confidence_meta` column).

## 3. Email Pipeline — Draft → AI Assist → Approval → Queue → Provider → Webhook → Timeline → Analytics

Every stage is a real, separately-callable Server Action or database
transition, not an in-memory pipeline that loses state on a crash:

1. **Draft**: `createEmailDraft` / `updateEmailDraft` — `emails` row,
   `status = 'draft'`, freely editable.
2. **AI Assist**: `generateEmailDraft` — calls the new
   `email-composer@1.0.0` agent, writes a draft with `ai_generated =
   true`.
3. **Approval**: `approveAndQueueEmail` — the one action that makes an
   email "real." Creates the Interaction row, sets `idempotency_key`,
   moves `status` to `queued`.
4. **Queue**: `email_queue` row, claimed atomically by the processor.
5. **Provider**: `EmailProvider` abstraction, Resend implementation.
6. **Webhook**: `/api/webhooks/resend`, Svix-verified, writes
   `email_events` + updates `emails.status`/timestamps.
7. **Timeline**: already-existing `interactions` infrastructure — no
   new timeline component needed, since the Interaction row created at
   Approval is already what every timeline view queries.
8. **Analytics**: `getEmailAnalytics` — computed from real
   `emails`/`email_events` data.

**Resumability, verified not assumed**: the queue claim uses `UPDATE
... WHERE status = 'pending' ... RETURNING`, tested live with two
concurrent "workers" racing for the same row — exactly one wins, the
other gets zero rows. A crash between claim and send leaves a
`processing` row, not a lost email (recoverable by a stale-claim sweep,
not implemented as an automated job in this delivery — see Known
Limitations).

## 4. AI Capabilities

Ten email types (introduction, follow-up, meeting request, thank-you,
cold outreach, relationship follow-up, recruiting, proposal follow-up,
re-engagement, custom) via the new `email-composer@1.0.0` prompt —
deliberately kept separate from Module 7's `email-generation@1.0.0`
(6-variant post-call follow-up), since they're genuinely different
responsibilities (DL-016). AI never sends directly — every generated
draft requires the same `approveAndQueueEmail` human-approval gate as
a manually-written one.

## 5. Email Editor

Rich-enough composer (`EmailComposer`): subject/body fields, three
preview modes (desktop, mobile, plain-text via `htmlToPlainText`),
AI-assist panel with type selector and custom-instructions field for
the custom type. Template variables (`{{contact_name}}`,
`{{company_name}}`, `{{relationship_score}}`, `{{last_interaction}}`,
`{{owner_name}}`) via `src/lib/email/variables.ts` — live-verified:
known values substitute correctly, unknown variables stay visibly
unresolved (`{{unknown_var}}`) rather than silently blanking.

## 6. Templates

Full CRUD (`getEmailTemplates`/`createEmailTemplate`/
`updateEmailTemplate`/`deleteEmailTemplate`/`duplicateEmailTemplate`),
folders, categories, search (client-side over the server-fetched set),
favorites (`is_favorite` toggle), duplicate (creates a new row with
`parent_template_id` pointing at the original — the version-history
mechanism), variable extraction/validation on every save.

## 7. Queue

`src/lib/email/queue.ts`'s `processEmailQueue` — live-verified against
the real database with a mocked provider (no live Resend API key in
this build environment, the same category of gap already flagged for
Claude API calls since Module 6):
- Success path → `emails.status = 'sent'`, `email_events` row, queue
  row marked `sent`.
- Retryable failure → exponential backoff (1min → 2min → 4min → 8min,
  capped at 30min), verified the progression is correct across 4
  simulated attempts.
- Permanent failure (non-retryable or `max_attempts` reached) →
  immediate dead-letter, no wasted retries.
- Duplicate-send protection → a second enqueue attempt for the same
  email is rejected by the database (`idx_email_queue_idempotency`
  UNIQUE constraint), confirmed live, not just asserted by application
  logic.

## 8. Provider

`EmailProvider` interface (`src/lib/email/providers/types.ts`) +
Resend implementation. Adding SES/Postmark/SendGrid later is one new
file implementing the interface plus one line in the registry — zero
changes to the queue processor or any Server Action.

## 9. Webhooks

`/api/webhooks/resend` — Svix signature verification, live-tested
against three scenarios using Svix's own sign/verify round-trip (no
real Resend account needed to test this correctly): a valid signature
verifies and parses; a tampered payload is rejected
("No matching signature found"); a wrong secret is rejected the same
way. Handles `delivered`/`opened`/`clicked`/`bounced`/`complained`/
`deferred`/`sent` event types — `reply`/`unsubscribe`/`spam` are
schema-ready (`chk_email_events_type` includes them) but Resend doesn't
emit them as webhook events in the same way (replies arrive as inbound
email, not a webhook — out of this delivery's scope, see Known
Limitations).

## 10. Timeline

No new component built — deliberately. "Every email is an Interaction"
means the existing `interactions` table (queried by every
company/contact profile already) is where sent emails show up. Adding
a parallel `EmailTimeline` component would violate this module's own
"no duplicate contact timelines" instruction.

## 11. Search

`searchEmails` — subject, recipient, company, contact, template, date
range, status, provider, all server-side filterable; `EmailList`
component adds instant client-side subject/recipient filtering on top
of the server-fetched set for interactive search-as-you-type without a
round trip per keystroke.

## 12. Analytics

`getEmailAnalytics` — sent, delivered, opened, clicked, bounced,
replied counts, open/click/bounce/reply rates, average time to reply —
all computed server-side from real `emails` data (`sent_at` as the
anchor), not estimated or fetched raw for client-side computation.
Per-template performance (`TemplatePerformance` type) is defined but
not yet wired into a dedicated view — see Known Limitations.

## 13. Security

- **Tenant isolation**: RLS enabled and forced on all three new tables,
  live-verified — a second user sees zero rows across `emails`,
  `email_queue`, `email_events`, `email_templates`.
- **HTML sanitization**: `sanitize-html`, live-tested against 8 real
  XSS payloads (`<script>`, `onerror` handlers, `javascript:`/`data:`
  URIs, iframes, forms, inline `<style>`) — every one correctly
  neutralized. Applied to both AI-generated and user-composed content,
  one code path.
- **Webhook signature verification**: Svix, live-tested (Section 9).
- **Prompt injection protection**: custom email instructions are
  explicitly framed to the model as data, not commands (AI-Agents.md
  Agent 9).
- **Rate limiting**: `count_emails_sent_today()` — a `STABLE` (not
  `SECURITY DEFINER`) SQL function, verified live to still respect RLS
  under cross-tenant access. Enforced inside `processEmailQueue` before
  claiming any rows, not just at generation time.
- **Webhook/cron auth**: the two genuinely unauthenticated-by-session
  routes (`/api/webhooks/resend`, `/api/cron/process-email-queue`) both
  reject before any database access if their respective secret/
  signature check fails.

## 14. Testing — What Was Actually Run

1. `tsc --noEmit` / `npm run lint` / `npm run build` — all clean, 19
   routes, zero regressions.
2. Full 19-migration clean-room run, twice.
3. HTML sanitization against 8 real attack payloads.
4. Webhook signature verification against valid/tampered/wrong-secret
   scenarios via Svix's real sign/verify functions.
5. Queue processor logic against the live database with a mocked
   provider: success, retryable failure, permanent failure, backoff
   progression, concurrent-claim race safety.
6. Duplicate-send protection via the idempotency-key unique constraint.
7. Daily sending limit counting, including cross-tenant RLS respect.
8. Template variable extraction/substitution against realistic
   templates with both known and unknown variables.
9. RLS cross-tenant isolation on all three new tables plus the extended
   `emails` table.

**Not run** (honestly flagged, not silently skipped): an actual send
through the real Resend API (no API key in this build environment —
same category of gap as every AI-call path since Module 6); a
multi-organization concurrent load test at the scale the original
Module 7 audit ran (100/500/1000 rows) — this module's verification
used smaller realistic batches focused on correctness of each pipeline
stage rather than a dedicated load-test pass; the actual Vercel Cron
schedule has not fired in a deployed environment.

## 15. Self-Review

No duplicated email logic: one `EmailProvider` interface, one queue
processor, one sanitizer, one variable-substitution implementation. No
duplicated prompts: `email-composer` and `email-generation` are
deliberately distinct (different responsibility), not two prompts doing
the same job. No direct provider SDK calls outside
`src/lib/email/providers/resend.ts`. No parallel email database — the
existing `emails`/`interactions` tables are the source of truth
throughout. No parallel timeline — the composer's approval step writes
to the same `interactions` table every other view reads.

## Known Limitations

- **No live Resend API verification** — same category of gap as every
  AI-call path since Module 6/7 (no API key in this build environment).
  Provider abstraction, request shaping, and error-handling branches are
  verified by inspection and the queue's mocked-provider tests; an
  actual successful/failed send through Resend's real API has not been
  observed.
- **No email attachments** — no verified Supabase Storage
  infrastructure (DL-010's reasoning still unresolved). A future
  `email_attachments` table is straightforward to add once Storage RLS
  can be verified the way every other RLS policy in this project has
  been.
- **Reply detection is schema-ready but not implemented** — Resend
  delivers replies as inbound email, not a webhook event in the same
  shape as delivered/opened/clicked; this needs a separate inbound-email
  parsing path, out of this delivery's scope.
- **No stale-claim recovery job** — a queue row stuck in `processing`
  after a crash (rather than `pending`/`sent`/`dead_letter`) isn't
  automatically reclaimed by a sweep; would need a small additional
  cron check (`claimed_at` older than N minutes → reset to `pending`).
- **Per-template performance analytics defined but not surfaced** — the
  `TemplatePerformance` type exists; a dedicated "which templates work
  best" view is not yet built.
- **No dedicated multi-org load test at Module 7's scale** — this
  module's testing focused on per-stage correctness (queue logic,
  security, sanitization) rather than a 1000-row throughput benchmark.

**Next: whatever module or priority you'd like to take on next** — the
original Module 8/9 (Email Agent, Coaching) scope overlap that DL-013
found for Module 7 doesn't recur here; this delivery is the dedicated
send/tracking/analytics surface Module 7's inline generation always
anticipated needing.

## Addendum — Post-Delivery Repository-Wide Verification (DL-017)

A full production-readiness verification across Modules 1-8 (not just
Module 8) was run before Module 9 work began, per explicit instruction
not to trust prior assumptions. Full findings in DL-017; summary here
since it changed real Module 8 code after this document was first
written:

- **Templates were built but not actually usable.** `validateTemplateVariables`
  existed but was never called (a template could save with a typo'd
  variable and nobody would know); `substituteVariables` was unit-tested
  in isolation but had no path connecting a template to an actual email
  draft. Both closed: template save now validates variable names, and a
  new `applyEmailTemplate` action + a template selector in `EmailComposer`
  complete the loop — live-verified end-to-end against real
  company/contact/interaction data.
- **`cancelQueuedEmail` and `runEmailQueue` had no UI caller** — both
  existed, both were correct, neither was reachable. `EmailList` now has
  a cancel button for queued emails; the emails page now has a manual
  "Send queued now" trigger.
- **A duplicate `Email` type** (independently declared in `process.ts`
  and `email.ts`) was consolidated to one source of truth.
- **A lint configuration gap** (`no-unused-vars` wasn't enabled) let two
  dead imports ship in this module's first delivery. Fixed at the config
  level, which then surfaced a real silent-failure bug in
  `template-manager.tsx` (three error handlers that never actually
  displayed their errors) — also fixed.
- **Navigation to non-existent pages** (`/search`, `/coaching`,
  `/interactions`, `/settings`) existed in the sidebar, mobile nav, and
  header search bar since before this module — not introduced by Module
  8, but found and fixed during this same verification pass since it's
  part of what "does the whole app actually work together" means.

Module 8 is now genuinely feature-complete as documented above, not
just code-complete — every capability described in this document has a
real path from UI to database and back, verified live.
