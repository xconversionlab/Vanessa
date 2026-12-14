# Vanessa — AI Sales Intelligence & Relationship Manager

Built under Master Specification v1.1.0. Three engineering artifacts govern
this project:

- **`vanessa-master-spec.md`** (outside this repo, delivered separately) —
  what the system is supposed to be.
- **`docs/decision-log.md`** — why major decisions were made.
- **`CHANGELOG.md`** — how the system evolved, module by module.

## Setup

```bash
npm install
cp .env.example .env.local
```

Configure `.env.local` with your Supabase project credentials (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`) and `GEMINI_API_KEY`. The V2 integration defaults to individual-account sign-in and a public product page. See [V2 integration and launch checklist](V2-INTEGRATION.md) for configuration, the invitation-only pilot, and the separately protected legacy owner mode.

Apply the schema (`supabase/migrations/00001`–`00024`) to your Supabase project:

```bash
supabase link --project-ref <your-project-ref>
supabase db push              # applies supabase/migrations/*.sql in order
supabase gen types typescript --linked > src/types/database.ts
```

Then:

```bash
npm run dev
```

## Status

- ✅ Module 1 — Project Scaffold & Authentication
- ✅ Module 2 — Database Schema & Migrations
- ✅ Module 3 — Company Management
- ✅ Module 4 — Contact Management
- ✅ Module 5 — Lead Import
- ✅ Module 6 — AI Core: Claude Client & Agent Framework
- ✅ Module 7 — Universal Processor (incl. Smart Entity Resolution)
- ✅ Module 8 — Email Agent (Outbound Communication Platform)
- ✅ **v0.8.0 — Full repository production verification** (see
  `RELEASE-v0.8.0.md` and `docs/decision-log.md` DL-017)
- ✅ Module 9 — AI Sales Coach
- ✅ Module 10 — Relationship Intelligence & Memory Engine (not in the
  original roadmap — delivered ahead of the plan's original Module 10;
  see the Roadmap Reconciliation below)
- ✅ Module 11 — Lead Intelligence & Pre-Call Brief (this is the Master
  Spec's originally-planned Module 10, "Lead Research Agent & Pre-Call
  Brief," deferred and now delivered under its actual-sequence number)
- ✅ Module 12 — Universal Search & Command Center (originally planned
  as Module 11, "Universal Search" only — this delivery combined it
  with a deterministic Command Center dashboard; see DL-027)
- ✅ Module 13 — Sales Manager Agent (originally planned as Module 12,
  "Dashboard & Sales Manager Agent" — the dashboard shell was
  delivered as part of Module 12; this module delivered its remaining
  scope, the AI-generated Daily Brief, in the v1.0 final phase)

**v1.0**: all 13 modules delivered. The final phase also fixed a
silent scoring bug (DL-029), an XSS vector in the email preview
(DL-030), and established the automated test suite (`npm test` — 39
behavior-based tests over the deterministic layer).

**Roadmap Reconciliation**: the original module numbering and the
actual delivery numbering diverge starting at the original plan's
Module 10. No already-delivered module was renumbered to fix this —
only the not-yet-built tail of the plan was renumbered forward. Full
mapping table in `vanessa-master-spec.md` Section 12 and
`docs/decision-log.md` DL-023.

See `docs/module-1-delivery.md` through `docs/module-12-delivery.md` for
full delivery reports.

### Environment variables added in Module 8
- `RESEND_API_KEY` — Resend API key for sending
- `RESEND_WEBHOOK_SECRET` — Svix webhook signing secret (from your
  Resend webhook endpoint configuration)
- `CRON_SECRET` — shared secret for `/api/cron/process-email-queue`,
  set to match your Vercel Cron configuration

