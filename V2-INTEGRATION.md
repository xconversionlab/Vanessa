# Vanessa · V2 integration

This branch builds on the existing Next.js/Supabase Vanessa instead of replacing it with the incomplete TanStack/Grok export. V2's available screenshots informed the warm palette, public product experience, dedicated login, and workspace design. No source exists for the nested V2 gitlink.

## Included
- Responsive public product home, proposed pricing preview, sign-in, operator-controlled signup and password recovery.
- Individual-account commercial mode by default. Existing CRM actions continue to use verified RLS-scoped sessions. Old auto-minted owner sessions are rejected in this mode.
- Original personal mode remains available behind an independent, trusted hosting access boundary using VANESSA_PRIVATE_OWNER_MODE=true. Do not enable it on an unrestricted deployment.
- Real dashboard data, exact per-stage company counts, due follow-up queue, record search and a Promise Tracker using existing actions. Deal Rescue displays up to 12 open opportunities in recorded stages aged at least 14 days; missing stage dates do not count.
- Existing AI, import, contacts, companies, emails, relationship and coaching workflows remain on the original stack. No database migration or data deletion is part of this integration.

## Before a commercial launch
1. Use a fresh Supabase project for commercial accounts. Apply the existing migrations 00001–00024. Do not reuse the previously publicly auto-minted owner project's data or keys without auditing and revoking legacy sessions.
2. Configure Supabase URL/anon key, optional server-only service role for background email jobs, and the Gemini key. In Supabase Auth create invited pilot accounts, and configure email templates, SMTP, site URL and allowed redirect URLs for authentication. Set VANESSA_APP_URL to the exact deployed HTTPS origin, allowlist /auth/callback and /auth/callback?flow=recovery, and verify PKCE email confirmations and recovery links end to end.
3. Keep VANESSA_ALLOW_SIGNUP=false and disable self-service signups at the provider until the multi-account isolation test (including foreign-key relationships and RPCs), AI spend controls and outbound-email sender permissions are verified. The app flag gates the registration UI/action; Supabase's own signup settings must also enforce closed registration.
4. Verify with two fresh accounts that neither can access or mutate the other's rows, including direct API requests. Test login, password recovery, actual CSV import, promise fulfillment and AI generation on the pilot environment.
5. Shared organizations/teams, seats, billing, distributed quotas and team-specific email sending are not included. No payment is collected. Keep the pilot invitation-only until those launch risks are addressed.

## Existing private workspace
Do not change the currently deployed main branch until the new environment is configured and tested. Existing personal records are unchanged. To retain the previous direct-to-dashboard mode, only set VANESSA_PRIVATE_OWNER_MODE=true on a deployment with a separate trusted access control perimeter. A new commercial user account starts with its own records; no demo data is copied.
