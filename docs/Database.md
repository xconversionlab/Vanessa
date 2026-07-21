# Database.md

Reference documentation for the schema delivered in Module 2
(`supabase/migrations/00001`–`00023`). Generated against the live,
migrated schema (59 indexes / 13 tables / 13 policies confirmed) so this
document doesn't drift from what's actually applied. If a future
migration changes the schema, this file is updated in the same delivery
(Engineering Rules, Master Spec Section 17).

## Every Table

### `companies`
Facts about a recruiting prospect (Amazon DSP/Freight, FedEx Linehaul/P&D)
plus a clearly separated block of AI-inferred fields. Owned by `user_id`.
Key columns: `name`, `company_type`, `dot_number`, `fleet_size`,
`lead_stage`, `ai_opportunity_score`, `ai_confidence_meta` (DL-002).
Generated `fts` tsvector column for full-text search.

### `contacts`
A person, independent of which company they currently work at — the
relationship survives a job change (`primary_company_id` is a pointer,
not an identity). Key columns: `first_name`, `title`, `role`,
`ai_communication_style`, `ai_relationship_score`.

### `contact_companies`
Junction table preserving a contact's history across every company
they've been linked to, even after `primary_company_id` moves on.
`UNIQUE(contact_id, company_id)`.

### `interactions`
The relationship timeline. One row per call/email/LinkedIn/SMS/meeting/
proposal/note. Holds the raw QUO paste (`quo_transcript`, `quo_summary`)
and every AI-processed output (`ai_crm_notes`, `ai_pain_points`,
`ai_buying_signals`, `ai_objections`, `ai_promises_made/received`,
`ai_company_updates`/`ai_contact_updates` — proposals, not direct writes,
per DL-001). `company_id`/`contact_id` are nullable with `ON DELETE SET
NULL` — an interaction outlives the company or contact it was with.

### `action_items`
Follow-ups, callbacks, to-dos. Linked optionally to an interaction,
company, and/or contact. `action_type` is CHECK-constrained (DL-004) to
the six documented values.

### `emails`
Generated (and optionally sent) emails — six `variant`s, CHECK-constrained
(DL-004). Tracks Resend delivery/open/click state.

### `coaching_scores` / `coaching_summaries`
Per-interaction coaching output. `coaching_scores` has one row per
dimension (9 dimensions × 1 interaction, unique constraint enforced);
`coaching_summaries` is one row per interaction with the overall score
and narrative coaching.

### `patterns`
Pattern Intelligence Agent output (Phase 2 consumer, schema ships in
Phase 1). `pattern_type` CHECK-constrained (DL-004).

### `daily_briefs`
One row per user per day — the Sales Manager Agent's morning brief.
`UNIQUE(user_id, brief_date)`.

### `lead_imports`
Bulk import tracking/audit trail for Module 5. `status` CHECK-constrained.
As of Module 5: `parsed_rows` (jsonb — the parsed CSV, captured at parse
time; DL-010's chosen alternative to Supabase Storage) and `file_hash`
(text — SHA-256 of the raw upload, for idempotency warnings).

### `emails` (extended, Module 8)
Originally Module 2 (interaction_id, resend_id, opened_at, clicked_at).
Module 8 adds: `status` (draft→queued→sending→sent→delivered→opened→
clicked→bounced→complained→failed→cancelled, CHECK-constrained),
`provider` (resend/ses/postmark/sendgrid), `provider_message_id`,
`idempotency_key` (UNIQUE, drives duplicate-send protection),
`retry_count`, `last_error`, `thread_id`, `template_id` (FK to
`email_templates`), `scheduled_at`, per-event timestamp columns
(`delivered_at`/`bounced_at`/`complained_at`/`replied_at`/
`unsubscribed_at`/`deferred_at`), `ai_generated`/`ai_email_type`/
`ai_confidence_meta` (DL-002's provenance pattern, reaching this table
for the first time), and `updated_at` + trigger (a real gap — every
other production table had one, `emails` didn't, closed in this
migration rather than left for a future refactor).

### `email_templates`
Reusable templates: name, category, folder, subject, body, `variables`
(jsonb array of detected `{{tokens}}`), `is_favorite`, `version` +
`parent_template_id` (version history chain via duplication), soft
delete (`is_active`, DL-006 pattern).

### `email_queue`
Resumable send queue. `status` (pending/processing/sent/failed/
dead_letter/cancelled), `attempts`/`max_attempts`, `next_attempt_at`
(exponential backoff), `idempotency_key` (UNIQUE — the actual mechanism
behind duplicate-send protection, verified live in DL-016). Claimed
atomically (`UPDATE ... WHERE status = 'pending' ... RETURNING`), so
concurrent queue-processor invocations can't double-send the same row.

### `email_events`
Append-only webhook audit trail — every delivery/open/click/bounce/etc.
event, one row per occurrence (an email opened 5 times = 5 rows). The
`emails` row's own status/timestamp columns reflect current aggregate
state for the timeline; this table is where granular event history
lives (DL-015's explicit interpretation of "all webhook events become
timeline events").

### `ai_requests`
AI audit trail and token/cost tracking (Module 6, DL-012). One row per
AI API call regardless of which agent made it. Records: agent name,
prompt version, model, provider, input/output hashes, token counts,
estimated USD cost, execution time, retry count, validation result, and
status. `status` and `provider` are CHECK-constrained. Optional FK
references to `companies`, `contacts`, `interactions` for entity-level
AI activity tracing.

### `relationship_score_history`
Every relationship-score recalculation (Universal Processing Contract
Stage 3b) writes a row here — `score`, `previous_score`, and Section
18.5's additional tracked dimensions (communication frequency, trust
level, responsiveness, buying intent, decision-maker confidence, next
best action) — BEFORE updating the live `companies.ai_relationship_score`
/ `contacts.ai_relationship_score` column, so history is never destroyed
in place. `CHECK (company_id IS NOT NULL OR contact_id IS NOT NULL)`.

### `entity_resolution_log`
Audit trail for Stage 0's company/contact matching (Master Spec Section
18.1/18.2) — every resolution attempt records which signal matched
(`phone`/`dot_number`/`name_exact`/`name_fuzzy`/`email_domain`/`ai_fuzzy`/
`none`), the confidence, whether it auto-selected, and how many
candidates were found. Makes "why did Vanessa pick this company"
answerable after the fact, not a black box.

### `coaching_goals`
User-set improvement targets (Module 9) — per-dimension (using the
real 9-value `coaching_dimension` enum, DL-019) or overall-score goals,
with `target_date`, `status` (active/achieved/abandoned), and
`achieved_score` once met. No AI involvement — a user setting a
personal target doesn't touch `executeAgent()` or any prompt.

### `promises`
Individual promise/commitment tracking (Module 10, DL-021) — one row
per promise extracted from `ai_promises_made`/`ai_promises_received`
(the same AI-returned arrays already written to the interaction row),
giving each one a trackable `status` (outstanding/fulfilled/broken/
cancelled) the plain-text arrays alone couldn't support. Only an
explicit status transition is ever allowed — never a rewrite of the
promise text or its origin.

### `fact_change_log`
Append-only fact-change history (Module 10, DL-021) — written
immediately before `approveCompanyUpdates`/`approveContactUpdates`
(Module 7) apply an approved proposal, capturing the value a field
changed *from* (the live `companies`/`contacts` columns only ever hold
the current value). No Server Action issues an `UPDATE`/`DELETE`
against this table — "never overwrite history" enforced structurally,
not just by convention.

### `saved_searches`
Named, reusable search presets (Module 12) — a query string and/or a
`filters` jsonb blob (e.g. "Follow-ups due today," "High opportunity
leads"). `is_pinned` for quick access. No AI involvement.

### `search_history`
Recent query log (Module 12), capped to the most recent 20 per user by
application logic, not a DB constraint — a lightweight convenience for
"search again," not a full audit trail.

### `universal_search()` (RPC, extended Module 12)
Originally 3 result types (companies/contacts/interactions, Module 2).
Extended via `CREATE OR REPLACE FUNCTION` (migration 00022) to 8:
+ promises, follow-ups (`action_items`), coaching, emails, fact
changes. The original three branches are unchanged; five new branches
use the same `ts_rank`-ordered `UNION ALL` pattern, with real `fts`
columns for promises/action_items/coaching_summaries and `ILIKE`
matching for emails (subject only) and fact_change_log (lower query
volume, proportionate at Phase 1 scale — DL-026).

### `embeddings.companies` / `embeddings.interactions`
pgvector storage, 1536-dim, one row per company/interaction
(`UNIQUE(company_id)` / `UNIQUE(interaction_id)`). Kept in a separate
schema from the application tables (Architecture.md Section 2).

## Every Relationship

See `Architecture.md` Section 9 for the diagram. In FK terms:

| Table | Column | References | On Delete |
|---|---|---|---|
| companies | user_id | auth.users(id) | CASCADE |
| contacts | user_id | auth.users(id) | CASCADE |
| contacts | primary_company_id | companies(id) | SET NULL |
| contact_companies | contact_id | contacts(id) | CASCADE |
| contact_companies | company_id | companies(id) | CASCADE |
| interactions | user_id | auth.users(id) | CASCADE |
| interactions | company_id | companies(id) | SET NULL |
| interactions | contact_id | contacts(id) | SET NULL |
| action_items | user_id | auth.users(id) | CASCADE |
| action_items | interaction_id | interactions(id) | SET NULL |
| action_items | company_id | companies(id) | SET NULL |
| action_items | contact_id | contacts(id) | SET NULL |
| emails | user_id | auth.users(id) | CASCADE |
| emails | interaction_id / company_id / contact_id | respective tables | SET NULL |
| coaching_scores | user_id | auth.users(id) | CASCADE |
| coaching_scores | interaction_id | interactions(id) | CASCADE |
| coaching_summaries | interaction_id | interactions(id) | CASCADE |
| patterns | user_id | auth.users(id) | CASCADE |
| daily_briefs | user_id | auth.users(id) | CASCADE |
| lead_imports | user_id | auth.users(id) | CASCADE |
| embeddings.interactions | interaction_id | public.interactions(id) | CASCADE |
| embeddings.interactions | user_id | auth.users(id) | CASCADE |
| embeddings.companies | company_id | public.companies(id) | CASCADE |
| embeddings.companies | user_id | auth.users(id) | CASCADE |
| companies | lead_import_id | lead_imports(id) | SET NULL |

Design rule: a row that represents *memory* (interactions, action_items,
emails linked to an interaction) is never cascade-deleted when its
company or contact is removed — only the pointer is nulled. A row that
represents *the entity itself* (contacts belonging to a user, embeddings
belonging to an interaction) cascades. This is what makes "Vanessa never
forgets" a database guarantee, not just a UX promise — verified live in
Module 2's delivery (`docs/module-2-delivery.md` Section 15).

## Every Index (59 total, confirmed live)

```
embeddings.companies:    companies_company_id_key, companies_pkey,
                          idx_emb_companies_user, idx_emb_companies_vec
embeddings.interactions: idx_emb_interactions_user, idx_emb_interactions_vec,
                          interactions_interaction_id_key, interactions_pkey
public.action_items:     action_items_pkey, idx_action_items_company,
                          idx_action_items_contact, idx_action_items_interaction,
                          idx_action_items_user_due
public.coaching_scores:  coaching_scores_interaction_id_dimension_key,
                          coaching_scores_pkey, idx_coaching_scores_interaction,
                          idx_coaching_scores_user
public.coaching_summaries: coaching_summaries_interaction_id_key,
                          coaching_summaries_pkey, idx_coaching_summaries_user
public.companies:        companies_pkey, idx_companies_company_type,
                          idx_companies_dot, idx_companies_fts,
                          idx_companies_lead_stage, idx_companies_name_trgm,
                          idx_companies_state, idx_companies_tags,
                          idx_companies_user_id
public.contact_companies: contact_companies_contact_id_company_id_key,
                          contact_companies_pkey, idx_contact_companies_company,
                          idx_contact_companies_contact
public.contacts:         contacts_pkey, idx_contacts_company, idx_contacts_fts,
                          idx_contacts_name_trgm, idx_contacts_tags,
                          idx_contacts_user_id
public.daily_briefs:     daily_briefs_pkey, daily_briefs_user_id_brief_date_key,
                          idx_daily_briefs_user_date
public.emails:            emails_pkey, idx_emails_company, idx_emails_contact,
                          idx_emails_interaction, idx_emails_user
public.interactions:     idx_interactions_channel, idx_interactions_company,
                          idx_interactions_contact, idx_interactions_fts,
                          idx_interactions_occurred, idx_interactions_outcome,
                          idx_interactions_user_id, interactions_pkey
public.lead_imports:     idx_lead_imports_user, lead_imports_pkey
public.patterns:         idx_patterns_user, patterns_pkey
```

Every FK has a supporting index (verified programmatically in Module 2's
delivery). Three index families beyond plain B-tree FK/lookup indexes:

- **GIN + tsvector** (`idx_*_fts`) — full-text search.
- **GIN + pg_trgm** (`idx_*_name_trgm`) — fuzzy name matching.
- **ivfflat + vector_cosine_ops** (`idx_emb_*_vec`) — semantic search.

## Every RLS Policy (13 total, confirmed live)

Every table: one `FOR ALL` policy, `USING (auth.uid() = user_id)` with a
matching `WITH CHECK` (DL-005), except `contact_companies`, which has no
direct `user_id` column and instead checks ownership through its parent:

```sql
USING (contact_id IN (SELECT id FROM contacts WHERE user_id = auth.uid()))
```

All 13 tables also have `FORCE ROW LEVEL SECURITY` set (DL-005), so even
a query running as the table owner role is still subject to these
policies — RLS isn't just enabled, it's unconditional.

## Every Migration

| # | File | Summary |
|---|------|---------|
| 00001 | extensions.sql | pgcrypto, pg_trgm, vector |
| 00002 | enums.sql | 7 enums |
| 00003 | companies.sql | `companies` + shared `update_updated_at()` trigger fn |
| 00004 | contacts.sql | `contacts` + `contact_companies` |
| 00005 | interactions.sql | `interactions` |
| 00006 | action_items.sql | `action_items` |
| 00007 | emails.sql | `emails` |
| 00008 | coaching.sql | `coaching_scores`, `coaching_summaries` |
| 00009 | patterns.sql | `patterns` |
| 00010 | daily_briefs.sql | `daily_briefs` |
| 00011 | lead_imports.sql | `lead_imports` |
| 00012 | embeddings.sql | `embeddings.companies`, `embeddings.interactions` |
| 00013 | search_functions.sql | `search_interactions()`, `universal_search()` |
| 00014 | rls_policies.sql | RLS on all 13 tables |
| 00015 | ai_provenance.sql | `ai_confidence_meta` columns (DL-002) |
| 00016 | lead_import_tracking.sql | `lead_imports.parsed_rows`/`file_hash`, `companies.lead_import_id` (Module 5, DL-010) |
| 00017 | ai_requests.sql | `ai_requests` table — AI audit trail + token/cost tracking (Module 6, DL-012) |
| 00018 | relationship_history_and_entity_resolution.sql | `relationship_score_history`, `entity_resolution_log` tables + `match_companies_by_name()`/`match_contacts_by_name()` pg_trgm RPC functions (Module 7, Master Spec Section 18, DL-014) |
| 00019 | email_platform.sql | Extends `emails` (status, provider, retry/idempotency, webhook timestamps, `updated_at`, `ai_confidence_meta`); new `email_templates`, `email_queue`, `email_events` tables; `count_emails_sent_today()` RPC (Module 8, DL-015/DL-016) |
| 00020 | coaching_goals.sql | New `coaching_goals` table — user-set improvement targets, uses the real 9-value `coaching_dimension` enum (Module 9, DL-019) |
| 00021 | memory_engine.sql | New `promises` (individual promise/commitment tracking with status) and `fact_change_log` (append-only fact-change history) tables (Module 10, DL-021) |
| 00022 | universal_search_command_center.sql | Real `fts`+GIN indexes on `promises`/`action_items`/`coaching_summaries`; extends `universal_search()` from 3 to 8 result types; new `saved_searches`, `search_history` tables (Module 12, DL-026) |
| 00023 | ai_provider_google.sql | Extends `chk_ai_requests_provider` to admit `'google'` and repoints the column default; required by the Gemini transport migration — without it every audit insert is rejected and silently discarded (DL-031) |

**Module 11 (Lead Intelligence & Pre-Call Brief) added no migration.**
Confirmed live in a full 21-migration clean-room run, unchanged from
Module 10 — the first module since Module 6 to need zero schema
change. Every column it writes to (`ai_research_data`,
`ai_last_researched_at`, `ai_opportunity_score`,
`ai_recruitment_score`, `ai_suggested_opener`, `ai_likely_objections`,
`ai_confidence`) already existed from Module 2's original
`companies` table (migration 00003) — see DL-024.

Full content: `supabase/migrations/*.sql`. Full verification record:
`docs/module-2-delivery.md`.

## Future Migration Strategy

Binding rules from Master Spec Section 17.8, restated here for quick
reference when adding a table or column:

1. **Never edit or delete an applied migration.** A correction is a new,
   numbered migration (`00016_...`, `00017_...`, continuing the sequence
   — never reuse or reorder numbers).
2. **No destructive migrations against tables that can hold user data.**
   No bare `DROP COLUMN` / `DROP TABLE`. Deprecating a column is: (a) a
   migration that stops the column being written to by app code, (b) a
   later migration that migrates any remaining reads off it, (c) only
   then, a separate, explicitly-approved migration that drops it.
3. **RLS is enabled and forced on every new table, no exceptions**,
   in the same migration that creates the table — never a follow-up.
4. **Every new table gets `user_id` and `org_id`** (Section 2.4) even if
   Phase 3 multi-tenancy is years away — retrofitting `org_id` onto a
   populated table is exactly the kind of migration this rule avoids
   needing.
5. **Every FK ships with a supporting index in the same migration.**
   Module 2's one gap (`embeddings.companies.user_id`) was caught by a
   programmatic check before delivery — run the same check
   (`docs/Testing.md` → Database Testing) before any future schema PR.
6. **Value-list columns get a CHECK constraint** if the column's
   allowed values are known and closed (DL-004's pattern) — don't ship a
   bare `text` column for a field the application already treats as an
   enum.
7. **This file, `Architecture.md`, and the Decision Log are updated in
   the same delivery** as any migration that changes what they describe
   — never as a follow-up.
