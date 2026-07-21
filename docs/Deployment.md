# Deployment.md

## Environment Variables

See `.env.example` for the canonical list. Summary by where each is used:

| Variable | Used by | Exposed to browser? |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | all 3 Supabase clients | Yes (by design) |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | browser + server clients | Yes (by design — RLS is the real boundary) |
| `SUPABASE_SERVICE_ROLE_KEY` | `admin.ts` only | **Never** |
| `GEMINI_API_KEY` | `src/lib/ai/claude.ts` (Module 6+) | **Never** |
| `GROK_API_KEY` | `src/lib/ai/grok.ts` (Module 6+) | **Never** |
| `RESEND_API_KEY` | email send action (Module 8+) | **Never** |
| `RESEND_FROM_EMAIL` | email send action | **Never** |
| `N8N_WEBHOOK_SECRET` | `/api/webhooks/n8n` | **Never** |
| `N8N_BASE_URL` | server-side n8n calls (Phase 2) | **Never** |
| `CRON_SECRET` | `/api/cron/morning-brief` | **Never** |
| `NEXT_PUBLIC_APP_URL` | auth redirect URLs | Yes (by design) |

Anything without `NEXT_PUBLIC_` prefix is server-only by Next.js
convention *and* is additionally guarded with `import "server-only"` in
the three files that hold real secrets (`admin.ts`, and every Module 6+
AI client), so an accidental import from a Client Component fails at
build time rather than shipping a key to the browser (Section 17.9).

## Supabase Setup

1. Create a project on Supabase (Pro plan — required for pgvector row
   volume and daily backups at Vanessa's expected scale).
2. Enable extensions via Dashboard → Database → Extensions, or let
   migration `00001` do it (`pgcrypto`, `pg_trgm`, `vector`).
3. Link the CLI: `supabase link --project-ref <ref>`.
4. Apply the schema: `supabase db push` (applies
   `supabase/migrations/*.sql` in order — see `docs/Database.md` for the
   full migration list).
5. Regenerate types against the real project:
   `supabase gen types typescript --linked > src/types/database.ts`
   (supersedes the introspection-based version documented as a known
   limitation in `CHANGELOG.md`'s Module 2 entry).
6. Configure Auth → URL Configuration: Site URL and Redirect URLs must
   include your Vercel deployment URL + `/callback`.
7. Confirm RLS is enabled on every table (`docs/Database.md` — 13/13
   expected) via Dashboard → Authentication → Policies, as a manual
   sanity check before going live.

## Vercel Deployment

1. Import the repository into Vercel.
2. Framework preset: Next.js (auto-detected).
3. Set all non-`NEXT_PUBLIC_` environment variables as **server-only**
   Vercel env vars (default behavior — just don't check "Expose to
   browser" for any of them, which isn't an option Vercel gives for
   non-prefixed vars anyway).
4. Set `NEXT_PUBLIC_APP_URL` to the production domain once known (a
   custom domain, not `*.vercel.app`, if a custom domain is in use).
5. `vercel.json` cron entry (added in Module 12) points
   `/api/cron/morning-brief` at a daily schedule; Vercel's Hobby tier
   only supports daily-granularity crons — confirm the plan supports the
   desired frequency before Module 12 ships.
6. Deploy. First deploy will fail the build if any required env var is
   missing — the three Supabase client constructors throw descriptive
   errors specifically so this fails loud at build/boot time, not
   silently at first user request (Module 1 design choice).

## Railway Deployment (n8n, Phase 2+)

1. Deploy the official n8n Railway template.
2. Set n8n's own auth (basic auth or SSO) — this is n8n's admin UI, not
   Vanessa's; keep it separate from Supabase Auth entirely.
3. In n8n, add Supabase credentials using the **service role key** (n8n
   workflows act on behalf of the single user, similar to the cron
   route's justification for using the admin client — Section 17.9).
4. Add Vanessa's `N8N_WEBHOOK_SECRET` as an n8n environment variable so
   outbound calls to `/api/webhooks/n8n` can be signed/verified.
5. Not required for Phase 1 — only stand this up when Module 12 (or a
   Phase 2 module) actually needs a scheduled workflow beyond what
   Vercel's cron already covers.

## Secrets

- Rotate `SUPABASE_SERVICE_ROLE_KEY`, `GEMINI_API_KEY`, `GROK_API_KEY`,
  `RESEND_API_KEY` on any suspected leak — all four are Vercel env vars,
  rotated via Vercel's dashboard with zero code changes.
- `CRON_SECRET` / `N8N_WEBHOOK_SECRET` are app-generated random strings
  (`openssl rand -hex 32`), not tied to any third party — rotate freely.
- No secret is ever committed; `.env.local` is gitignored (Module 1's
  `.gitignore`); `.env.example` holds only variable names, never values.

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

Not yet implemented as of Module 3 (no dedicated module for it in the
Phase 1 roadmap — folded into Phase 2's "advanced dashboards" or handled
via Vercel/Supabase's own built-in observability until then):

- **Vercel**: built-in request logs, function execution duration, error
  rate — sufficient for Phase 1's single-user scale without adding a
  third-party APM.
- **Supabase**: built-in query performance insights, connection pool
  usage, and the Postgres logs — check here first for anything
  database-shaped that feels slow.
- **AI cost/usage** (Module 6+): logged per-call at minimum (model,
  token counts, latency) so a runaway agent or prompt regression is
  visible in Anthropic's / xAI's own usage dashboards, cross-referenced
  by `prompt_version` from `ai_confidence_meta` when diagnosing which
  prompt version caused a cost or quality regression.
