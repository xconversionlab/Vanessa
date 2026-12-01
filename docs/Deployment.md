# Deployment.md

## Environment Variables

See `.env.example` for the canonical list. Summary by where each is used:

| Variable | Used by | Exposed to browser? |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | `client.ts`, `server.ts`, `admin.ts`, `middleware.ts` | Yes (by design) |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | `client.ts`, `server.ts`, `middleware.ts` | Yes (by design — RLS is the real boundary) |
| `SUPABASE_SERVICE_ROLE_KEY` | `src/lib/supabase/admin.ts` only (single-owner session, cron, webhook) | **Never** |
| `GEMINI_API_KEY` | `src/lib/ai/claude.ts` (Module 6+) | **Never** |
| `RESEND_API_KEY` | `src/lib/email/providers/resend.ts` (Module 8+) | **Never** |
| `RESEND_FROM_EMAIL` | `src/lib/email/queue.ts` fallback sender address | **Never** |
| `RESEND_WEBHOOK_SECRET` | `src/app/api/webhooks/resend/route.ts` | **Never** |
| `CRON_SECRET` | `src/app/api/cron/process-email-queue/route.ts` | **Never** |

Anything without `NEXT_PUBLIC_` prefix is server-only by Next.js
convention *and* is additionally guarded with `import "server-only"` in
the modules that hold real secrets (`admin.ts`, `owner.ts`, and
`src/lib/ai/claude.ts`), so an accidental import from a Client
Component fails at build time rather than shipping a key to the browser.

## Supabase Setup

1. Create a project on Supabase (Pro plan — required for pgvector row
   volume and daily backups at Vanessa's expected scale).
2. Enable extensions via Dashboard → Database → Extensions, or let
   migration `00001` do it (`pgcrypto`, `pg_trgm`, `vector`).
3. Link the CLI: `supabase link --project-ref <ref>`.
4. Apply the schema: `supabase db push` (applies
   `supabase/migrations/00001`–`00023` in order — see `docs/Database.md`
   for the full migration list).
5. Confirm RLS is enabled and forced on all CRM tables via Dashboard →
   Authentication → Policies. No manual user signup is required — on first
   visit, the server resolves your primary `auth.users` row (or creates
   `owner@vanessa.local` automatically if empty) and scopes all queries
   through RLS (`auth.uid() = user_id`).

## Vercel Deployment

1. Import the repository into Vercel.
2. Framework preset: Next.js (auto-detected).
3. Configure required environment variables in Vercel Project Settings:
   `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`,
   `SUPABASE_SERVICE_ROLE_KEY`, `GEMINI_API_KEY`, plus optional
   `RESEND_API_KEY`, `RESEND_FROM_EMAIL`, `RESEND_WEBHOOK_SECRET`, and
   `CRON_SECRET` for outbound email queue and webhooks.
4. `vercel.json` configures `/api/cron/process-email-queue` once daily
   at 03:00 UTC (08:30 India Standard Time), using `0 3 * * *` so it is
   compatible with Vercel Hobby's once-per-day cron limit. The Emails
   page also provides a manual **Send queued now** action for immediate
   processing between scheduled runs.
5. Deploy and verify `GET /api/health` returns `200` with `status: "ok"`.
   Opening `/` loads `/dashboard` directly without any login screen.

## Secrets

- Rotate `SUPABASE_SERVICE_ROLE_KEY`, `GEMINI_API_KEY`, `RESEND_API_KEY`,
  `RESEND_WEBHOOK_SECRET`, and `CRON_SECRET` via Vercel Project Settings
  with zero code changes.
- No secret is ever committed; `.env.local` is gitignored; `.env.example`
  holds only variable names, never values.

## Backups

- Supabase Pro includes daily automated backups with point-in-time
  recovery (PITR) — confirm PITR is enabled in Dashboard → Database →
  Backups before the first real user data is entered (not on by default
  on every plan tier; verify rather than assume).
- Migrations themselves are the schema's backup — the full schema can be
  reconstructed from `supabase/migrations/*.sql` against a fresh Postgres
  instance in minutes (proven repeatedly during Module 2's verification).

## Recovery

1. **Data loss / corruption**: restore from Supabase PITR to a point
   before the incident (Dashboard → Database → Backups → Restore).
2. **Schema corruption from a bad migration**: this is why migrations are
   additive-only (Section 17.8) — a bad migration is fixed by a new
   corrective migration, not by editing history, so recovery never
   requires reasoning about what the schema "used to" look like at an
   arbitrary point.
3. **Full environment loss** (Vercel project deleted, etc.): re-import
   the repo, re-set env vars from the password manager / secrets store
   (not from memory), re-link Supabase — no data loss, since Supabase is
   the durable store, not Vercel.

## Rollback

- **App code**: Vercel keeps every deployment; rolling back is
  "promote a previous deployment" in the Vercel dashboard — instant, no
  rebuild.
- **Database schema**: no automatic down-migrations by design (Section
  17.8 — corrections are forward-only new migrations). If a migration
  needs to be "undone," the correct action is authoring
  `000XX_revert_<what>.sql` that undoes its effect, reviewed with the
  same rigor as any other migration — not a blind `migrate down`.
- **Coordinating an app+schema rollback**: because migrations are
  additive, an older app version is generally still compatible with a
  newer schema (new nullable columns don't break old queries) — but a
  rollback that needs to un-apply a migration the current app version
  depends on requires rolling back the app first, schema second.

## Monitoring

- **Vercel**: built-in request logs, function execution duration, error
  rate — sufficient for single-user scale without adding a third-party APM.
- **Supabase**: built-in query performance insights, connection pool
  usage, and the Postgres logs — check here first for anything
  database-shaped that feels slow.
- **AI cost/usage** (Module 6+): logged per-call at minimum (model,
  token counts, latency) in `ai_requests` and visible in Google AI Studio /
  Gemini usage dashboards, cross-referenced by `prompt_version` from
  `ai_confidence_meta` when diagnosing which prompt version caused a cost
  or quality regression.
