# Vanessa v0.7.0 — Release Notes

**Date:** 2026-07-20
**Master Spec:** v1.2.0
**Modules:** 1-7 complete (Project Scaffold, Database, Company
Management, Contact Management, Lead Import, AI Core, Universal
Processor with Smart Entity Resolution)

## Production Deployment Checklist

### Pre-deployment
- [ ] Set environment variables in Vercel dashboard:
  - `NEXT_PUBLIC_SUPABASE_URL` — your Supabase project URL
  - `NEXT_PUBLIC_SUPABASE_ANON_KEY` — your Supabase anon key
  - `SUPABASE_SERVICE_ROLE_KEY` — your Supabase service role key
  - `ANTHROPIC_API_KEY` — your Anthropic API key (for AI features)
  - `NEXT_PUBLIC_APP_URL` — your deployment URL (e.g. https://vanessa.yourdomain.com)
- [ ] Run `npm install` and `npm run build` locally to verify clean build
- [ ] Apply all 18 migrations to your Supabase project in order:
  `supabase db push` or apply each file in `supabase/migrations/` sequentially
- [ ] Verify Supabase's pg_trgm extension is enabled
- [ ] Verify RLS is enabled and forced on all 16 tables
- [ ] Create a test user and verify signup/login flow works
- [ ] Test company CRUD (create, edit, deactivate)
- [ ] Test CSV import with a small sample file
- [ ] Test the Universal Processor with a real transcript (requires
  ANTHROPIC_API_KEY)
- [ ] Verify entity resolution matches a known company from a transcript

### Deployment
- [ ] Deploy to Vercel: `vercel --prod`
- [ ] Verify all routes load correctly
- [ ] Verify auth flow (signup → confirm email → login → protected routes)
- [ ] Run one end-to-end processing flow in production

### Post-deployment
- [ ] Monitor Vercel function logs for errors in the first 24 hours
- [ ] Check ai_requests table for any unexpected status values
- [ ] Verify no cross-tenant data leaks (test with two separate accounts)

## Rollback Procedure

1. **Vercel rollback**: `vercel rollback` to revert to the previous
   deployment. This is instant and doesn't touch the database.
2. **Database rollback**: if migration 00018 (the only new schema in
   v0.7.0 vs v0.6.0) needs reverting:
   ```sql
   DROP FUNCTION IF EXISTS match_contacts_by_name;
   DROP FUNCTION IF EXISTS match_companies_by_name;
   DROP TABLE IF EXISTS entity_resolution_log;
   DROP TABLE IF EXISTS relationship_score_history;
   ```
   No data in other tables is affected — 00018 only added new tables
   and functions, never altered existing ones.
3. **Full rollback**: revert to a Supabase database backup (available
   in the Supabase dashboard under Database → Backups) if a more
   serious schema issue is discovered.

## Disaster Recovery

- **Database**: Supabase provides automated daily backups (Pro plan) or
  point-in-time recovery (Team/Enterprise). For Hobby plan: manually
  export via `pg_dump` before each deployment.
- **Code**: every module is delivered as a cumulative zip; the most
  recent (`vanessa-module-7.zip`) contains the full repository history.
  Redeploying from any zip restores the complete codebase for that
  module.
- **AI costs**: the `ai_requests` table tracks every API call with
  estimated cost. If costs spike unexpectedly, check for a runaway
  agent loop (the rate limiter caps concurrent calls at 10 per user,
  but a batch operation calling processCall() in a loop would still
  accumulate costs). Circuit breaker: set `ANTHROPIC_API_KEY` to an
  empty string in Vercel environment variables to disable all AI
  calls immediately — the pipeline will gracefully fail at Stage 3a
  and still save a bare interaction row (Universal Processing Contract
  Stage 8, partial-failure path).

## Known Limitations

1. **AI call paths untested against live Claude API responses** — the
   framework compiles and integrates correctly, but actual model output
   quality hasn't been verified (sandbox has no API key).
2. **AI fuzzy matching (Section 18.1 signal 5) is registered but not
   wired in** — deterministic signals cover most transcripts.
3. **pg_trgm similarity handles character-level typos well but not
   word-level omission** ("Lone Star" won't match "Lone Star Freight").
4. **No automated test suite** — every module was verified via live
   database testing and manual inspection, not an automated
   Vitest/Playwright suite.
5. **Rate limiter is process-local** — correct for single-instance
   deployment, not for multi-instance.
6. **Non-UTF-8 CSV files** not auto-detected for Lead Import.
7. **No Resend integration yet** — email drafts are generated but not
   sent (Module 8 scope).

## Monitoring Checklist

- [ ] Vercel function invocation count and error rate
- [ ] Supabase database size and connection count
- [ ] `ai_requests` table: monitor `status != 'success'` rows for
  recurring failures
- [ ] `entity_resolution_log` table: monitor `auto_selected = false`
  frequency to gauge match quality
- [ ] `relationship_score_history` table: verify scores are accumulating
  correctly after processing calls
- [ ] Anthropic API usage dashboard: compare against `ai_requests`
  estimated costs for consistency

## Audit Summary (Phase 1-5 — conducted pre-release)

- **Code audit**: no TODOs/FIXMEs/console.logs; one PostgREST filter
  injection vector found and fixed (companies.ts, contacts.ts);
  one unused export (`MAX_IMPORT_ROWS`); type assertions reviewed —
  all safe with downstream validation.
- **Load test**: 100 exact lookups in 97ms; 100 fuzzy lookups in 72ms;
  500-row import simulation in 75ms; 100 interaction inserts in 161ms;
  100 relationship history inserts in 114ms. All within budget.
- **Security audit**: cross-tenant access blocked on all 16 tables
  (READ, UPDATE, DELETE all return 0 rows for wrong user); SQL
  injection survived; prompt injection mitigated (XML-escaped context
  blocks, user text in userMessage not systemPrompt); mass assignment
  prevented (explicit field whitelists on approval actions); 14
  server-only enforcements across sensitive modules.
- **Performance**: all routes under 7 kB individual, 102 kB shared JS;
  fuzzy-match queries under 2ms; no N+1 patterns found.
- **Documentation**: all 7 module delivery docs present; CHANGELOG
  headers for all 7 modules restored (5 were missing due to a
  prepend-and-replace artifact); decision log 1-14 sequential with no
  gaps; Database.md, API.md, AI-Agents.md all reflect reality.
