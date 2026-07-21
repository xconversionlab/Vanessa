# RELEASE-CHECKLIST.md

Permanent checklist. Run in full before any deployment to production —
not just before the "final" Phase 3 launch. Every completed module in
this project has already satisfied the subset of this list that applies
to it (see each `docs/module-N-delivery.md`); this file is what gets run
end-to-end before the app is actually put in front of real usage.

## Security Audit
- [ ] RLS enabled **and forced** on every table (`docs/Database.md` —
      confirm count matches the documented table count).
- [ ] Every RLS policy has a `WITH CHECK`, not just `USING`.
- [ ] Live cross-user isolation proof re-run (`docs/Testing.md` →
      Database Testing, steps 5–6) against the actual target database,
      not just the sandbox proxy used during earlier module verification.
- [ ] No secret-holding file (`admin.ts`, AI clients, email client)
      importable from a Client Component — verify via build failure test.
- [ ] Every Server Action validates input with Zod before any database
      call.
- [ ] `.env.local` / secrets never committed (`git log --all -p -- .env.local`
      returns nothing).
- [ ] Webhook signature verification in place for every `/api/webhooks/*`
      route before it's wired to a real third party.

## Performance Audit
- [ ] `next build` route table reviewed — no route regressed above its
      previous First Load JS size without a documented reason.
- [ ] FK-index-coverage query (`docs/Testing.md`) returns zero rows.
- [ ] `EXPLAIN ANALYZE` on `universal_search()` and any list/filter query
      introduced by the module under review — confirm index usage, not a
      sequential scan, once realistic data volume exists.
- [ ] `ivfflat` vector indexes reindexed if this release is the first to
      populate real embedding data at volume (`docs/CHANGELOG.md` Module
      2 known limitation).

## Accessibility Review
- [ ] Every interactive element reachable and operable by keyboard alone.
- [ ] `:focus-visible` styling present and visible (Module 1's
      `globals.css` baseline — confirm new components don't override it
      away).
- [ ] Form inputs have associated `<label>`/`htmlFor`.
- [ ] Error messages use `role="alert"`.
- [ ] `prefers-reduced-motion` respected for any new animation.
- [ ] Color contrast checked for any new palette usage against Section
      13.1's tokens (the tokens themselves were chosen for contrast;
      verify a new component didn't introduce a low-contrast pairing).

## Responsive Review
- [ ] 360px (mobile) — no horizontal scroll, no clipped content.
- [ ] 768px (Chromebook tablet mode).
- [ ] 1024px (Chromebook laptop mode).
- [ ] 1440px (desktop).

## Chromebook Compatibility
- [ ] No feature used that's absent from ChromeOS's Chrome build.
- [ ] No hover-only affordance for any primary action.
- [ ] Touch and trackpad both exercised for every new interactive
      component.

## Mobile Compatibility
- [ ] Bottom nav (`MobileNav`) reachable and correct on every new route.
- [ ] No layout assumes a persistent sidebar is visible.

## Database Verification
- [ ] Migration count in `supabase/migrations/` matches
      `docs/Database.md`'s migration table — update the doc if not.
- [ ] Table/index/policy counts re-queried live and match
      `docs/Database.md`.
- [ ] `npm run types:check-drift` passes (exit 0) against the target
      environment's actual applied schema. **Mandatory whenever this
      release touched `supabase/migrations/`** — do not skip on the
      assumption "the change was additive so types can't have drifted"
      (DL-018 found three columns silently mistyped as `unknown` this
      way, undetected across two prior releases because nothing ever
      re-checked). If the check fails, run `npm run types:generate` (or
      `supabase gen types typescript --linked` when Docker access to a
      real Supabase project is available) and commit the result before
      proceeding — see `docs/Development-Guide.md`'s "Regenerating
      Database Types" for the full procedure.

## Migration Verification
- [ ] Every migration file is additive-only — no `DROP` against a table
      that can hold user data, per Section 17.8.
- [ ] Migration numbering is strictly increasing with no gaps or reused
      numbers.
- [ ] `docs/Database.md`'s "Every Migration" table updated to match.

## Backup Verification
- [ ] Supabase PITR enabled and confirmed (Dashboard → Database →
      Backups) — not assumed from plan tier alone.
- [ ] A restore has actually been test-run at least once against a
      throwaway project, so "recovery works" is proven, not assumed.

## Rollback Verification
- [ ] Previous Vercel deployment confirmed promotable (test the
      "Promote to Production" action on a non-critical deploy at least
      once per quarter, not only when an incident forces the first
      attempt).
- [ ] Any schema change in this release has a documented forward-fix
      migration plan if it needs undoing (per `docs/Deployment.md` →
      Rollback — no down-migrations by design).

## Environment Validation
- [ ] Every variable in `.env.example` is set in the target environment
      (Vercel/Railway dashboards), with no leftover placeholder values.
- [ ] `NEXT_PUBLIC_APP_URL` matches the actual deployed domain (affects
      auth redirect correctness).

## API Verification
- [ ] Every Server Action reviewed against `docs/API.md`'s contract
      (auth check, Zod validation, `ActionResult` return shape).
- [ ] Every genuine HTTP route (`docs/API.md` → API Routes) has its
      documented auth mechanism actually implemented, not just planned.

## Authentication Verification
- [ ] Sign up → email confirmation → login → dashboard flow manually
      re-run against the target environment's actual email delivery
      (Supabase's default email provider, or a configured custom SMTP).
- [ ] Logout actually clears the session (not just redirects).
- [ ] Middleware route-protection matcher (`middleware.ts`) covers every
      route added since the last release.

## AI Prompt Version Verification
- [ ] Every agent's `prompt_version` constant matches what's actually
      being sent (no stale version string left after an unversioned
      prompt edit).
- [ ] Any prompt change since the last release re-run against the
      Module 6+ evaluation corpus (`docs/Testing.md` → AI Testing) with
      no accuracy regression.

## Documentation Completeness
- [ ] `vanessa-master-spec.md` unchanged unless explicitly approved
      (Section 17.13's contradiction-check discipline still applies to
      any proposed change).
- [ ] `docs/Architecture.md` reflects every flow this release
      added/changed.
- [ ] `docs/Database.md` reflects the actual applied schema (table,
      index, policy, migration counts all re-verified, not assumed
      current from memory).
- [ ] `docs/decision-log.md` has an entry for every deviation from the
      frozen spec introduced in this release.
- [ ] `CHANGELOG.md` has a complete entry for every module included in
      this release.
- [ ] `docs/AI-Agents.md` / `docs/API.md` updated for any agent or
      action added or changed.

## Production Build
- [ ] `npm run build` — zero errors, zero warnings.

## TypeScript
- [ ] `npm run typecheck` (`tsc --noEmit`) — zero errors, across the
      full accumulated codebase, not just files touched this release.

## ESLint
- [ ] `npm run lint` — zero warnings on all code, not just new files.

## Dependency Audit
- [ ] `npm audit` reviewed; no unaddressed high/critical vulnerabilities
      (the Module 1 practice of catching and patching a disclosed CVE
      before delivery, applied every release, not just the first).
- [ ] Dependency versions in `package.json` match what's actually
      installed (`package-lock.json` committed and current).

## Final Smoke Test
- [ ] Sign up as a fresh user, complete the core workflow this release
      enables end-to-end, on both a desktop browser and a Chromebook (or
      a Chromebook-width emulated viewport at minimum).
- [ ] Confirm no console errors on any touched page.
- [ ] Confirm no network request leaks a secret in its URL or body.
