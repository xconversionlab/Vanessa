# Vanessa v0.8.0 — Release Notes

**Date:** 2026-07-20
**Master Spec:** v1.2.0
**Modules:** 1-8 complete, plus a full repository-wide production
verification pass (DL-017) before this release.

## What's new since v0.7.0

Module 8 — Email Agent (Outbound Communication Platform): full email
pipeline (Draft → AI Assist → Approval → Queue → Provider → Webhook →
Timeline → Analytics), resumable send queue with exponential backoff
and duplicate-send protection, Resend provider integration with a
provider abstraction ready for SES/Postmark/SendGrid, Svix-verified
webhook processing, templates with working variable substitution,
search, and an analytics dashboard.

## Verification Summary (DL-017)

A complete, independent audit of Modules 1-8 was run before this
release — not just Module 8, and not trusting any prior module's
"done" status at face value. Real bugs were found and fixed in four
different modules:

1. **Dead navigation, repository-wide** — sidebar, mobile nav, and a
   header search bar visible on every page all linked to pages that
   were never built (scaffolded speculatively since Module 1). Removed.
2. **A duplicate `Email` type** across two files, consolidated.
3. **A gap in the lint configuration** that let two dead imports ship
   silently. Fixed, which then surfaced a real silent-failure bug in
   the template manager (error handlers that never displayed errors).
4. **Templates that were built but not actually usable** — variable
   validation existed but was never called; variable substitution was
   unit-tested but never connected to an actual email draft. Both
   closed with live end-to-end verification.
5. **Two unreachable Server Actions** (cancel queued email, manual
   queue trigger) — both existed correctly, neither had a UI caller.
   Both wired in.
6. **A stray scratch file** in the repository root, silently part of
   every typecheck since it was created. Removed.

Every RLS policy across all 17 public tables was re-verified live —
not just inspected — by seeding real data and attempting actual
cross-tenant reads and writes from a second user session.

## Production Deployment Checklist

### Pre-deployment
- [ ] Set environment variables in Vercel: `NEXT_PUBLIC_SUPABASE_URL`,
  `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`,
  `ANTHROPIC_API_KEY`, `RESEND_API_KEY`, `RESEND_WEBHOOK_SECRET`,
  `CRON_SECRET`, `NEXT_PUBLIC_APP_URL`
- [ ] Apply all 19 migrations to your Supabase project in order
- [ ] Verify `pg_trgm` extension is enabled
- [ ] Verify RLS is enabled and forced on all 17 public tables
- [ ] Configure a Resend webhook endpoint pointing to
  `https://<your-domain>/api/webhooks/resend`, copy its signing secret
  into `RESEND_WEBHOOK_SECRET`
- [ ] Confirm `vercel.json`'s cron schedule is picked up (Vercel
  Cron requires a Pro plan or higher for schedules more frequent than
  daily)
- [ ] Create a test user, verify signup/login, company/contact CRUD,
  CSV import, transcript processing, and sending a real test email
  through Resend

### Post-deployment
- [ ] Monitor Vercel function logs for the first 24 hours
- [ ] Check `ai_requests` for unexpected `status != 'success'` rows
- [ ] Check `email_queue` for rows stuck in `dead_letter` —
  investigate `last_error`
- [ ] Verify no cross-tenant data leaks with two separate test accounts

## Rollback Procedure

1. **Vercel rollback**: `vercel rollback` — instant, doesn't touch the
   database.
2. **Database rollback** for migration 00019 (the only new schema
   since v0.7.0):
   ```sql
   DROP FUNCTION IF EXISTS count_emails_sent_today;
   DROP TABLE IF EXISTS email_events;
   DROP TABLE IF EXISTS email_queue;
   DROP TABLE IF EXISTS email_templates;
   ALTER TABLE emails DROP COLUMN IF EXISTS status, DROP COLUMN IF EXISTS
     from_email, DROP COLUMN IF EXISTS cc, DROP COLUMN IF EXISTS bcc,
     DROP COLUMN IF EXISTS thread_id, DROP COLUMN IF EXISTS template_id,
     DROP COLUMN IF EXISTS scheduled_at, DROP COLUMN IF EXISTS idempotency_key,
     DROP COLUMN IF EXISTS retry_count, DROP COLUMN IF EXISTS last_error,
     DROP COLUMN IF EXISTS provider, DROP COLUMN IF EXISTS provider_message_id,
     DROP COLUMN IF EXISTS bounced_at, DROP COLUMN IF EXISTS complained_at,
     DROP COLUMN IF EXISTS replied_at, DROP COLUMN IF EXISTS unsubscribed_at,
     DROP COLUMN IF EXISTS deferred_at, DROP COLUMN IF EXISTS delivered_at,
     DROP COLUMN IF EXISTS ai_generated, DROP COLUMN IF EXISTS ai_email_type,
     DROP COLUMN IF EXISTS ai_confidence_meta, DROP COLUMN IF EXISTS updated_at;
   ```
   No data in Modules 1-7's tables is affected.
3. **Full rollback**: Supabase database backup restore.

## Disaster Recovery

Same as v0.7.0's RELEASE notes, plus: if Resend sending is failing
broadly (provider outage, bad API key), set `RESEND_API_KEY` to empty
in Vercel — the queue processor will fail sends gracefully (marked
`failed`/retried per the normal backoff logic) without crashing;
already-drafted and approved-but-unsent emails remain safely queued,
not lost.

## Known Limitations (carried forward + new)

All Known Limitations from `docs/module-7-delivery.md` and
`docs/module-8-delivery.md` still apply — most notably: no live Resend
API send has been observed in this build environment (no API key
available), no email attachments (no verified Supabase Storage), reply
detection is schema-ready but not implemented, and no automated
Vitest/Playwright test suite exists — every verification in this
project has been live/manual against a real database instead.

## Monitoring Checklist

- [ ] Vercel function invocation count and error rate
- [ ] `ai_requests` table: `status != 'success'` frequency
- [ ] `email_queue` table: `dead_letter` frequency and `last_error`
  patterns
- [ ] `entity_resolution_log`: `auto_selected = false` frequency
  (match quality signal)
- [ ] Resend dashboard vs. `emails` table counts for consistency
