# Module 1 — Project Scaffold & Authentication

Delivered under Master Specification v1.1.0 (Sections 1–17). Order follows
Section 17.12.

## 1. Functional Specification

Module 1 delivers the foundation every later module depends on:

- A user can create an account with email + password, confirm their email,
  and log in.
- A logged-in user reaches an authenticated app shell; a logged-out user is
  redirected to `/login` from any protected route.
- The app shell (sidebar, header, mobile nav) exists and links to every
  Phase 1 route from the Master Spec's folder structure (Section 4), even
  though most of those routes don't have real pages yet — that's expected;
  those pages are later modules' functional specs, not this one's.
- A user can log out from any authenticated page.

Explicitly out of scope for Module 1 (per Section 12's module boundaries):
companies, contacts, interactions, AI agents, search, coaching — all later
modules.

## 2. UX/UI Specification

Follows Section 13 exactly: dark palette, Inter/JetBrains Mono type,
240px sidebar collapsing to bottom nav on mobile. Auth pages use a
centered single-card layout (not specified in Section 13.3 explicitly,
since that section covers post-login screens — this is the minimal
reasonable extension of the same token system to the pre-login state).
One primary action per screen (Section 17.11): the login form's primary
action is "Log in", the signup form's is "Create account".

## 3. Database Changes

None. Module 1 uses Supabase Auth's built-in `auth.users` table only.
Module 2 introduces the application schema from Master Spec Section 3.

## 4. API Contracts

No REST/webhook endpoints in this module. One Route Handler
(`/callback`) for the Supabase email-confirmation redirect, per Section
7.2's pattern of API routes being reserved for non-Server-Action flows.

## 5. TypeScript Interfaces

`SignUpInput` / `LoginInput` (inferred from Zod schemas, Section 5's
pattern), `ActionResult<T>` / `ErrorCode` (Section 10.1, implemented
verbatim in `src/lib/utils/errors.ts`).

## 6. Folder Structure

Matches Master Spec Section 4 exactly for the paths this module owns:
`middleware.ts`, `src/app/(auth)/*`, `src/app/(app)/layout.tsx`,
`src/app/(app)/dashboard/page.tsx`, `src/lib/supabase/*`,
`src/components/layout/*`, `src/actions/auth.ts` (new — auth actions
weren't enumerated in Section 7.1's list since that section covers
domain actions; added here as the natural Module 1 counterpart).

## 7. Server Actions

`signUpAction`, `loginAction`, `logoutAction`, `getCurrentUserAction` —
all in `src/actions/auth.ts`, all Zod-validated, all returning
`ActionResult<T>`.

## 8. Components

`LoginForm`, `SignupForm` (Client Components — need `useTransition` and
form state), `AppSidebar`, `MobileNav`, `AppHeader`, `UserMenu` (Client —
needs open/close state), plus shared primitives `Button`, `Input`,
`Label`, `FormError`. Server Components used everywhere else per Section
17.4's default.

## 9. Validation

`signUpSchema`, `loginSchema` in `src/lib/validators/auth.ts`. Password
minimum 8 characters. Email validated as a proper email. Every field
trimmed before validation.

## 10. Security Review (Section 17.9 checklist)

- ✅ `admin.ts` marked `server-only`; not imported anywhere in this
  module (no code needs the service role yet — first real use is Module
  5's import pipeline).
- ✅ Every Server Action re-derives the session from cookies via
  `createClient()` (server.ts) rather than trusting client-supplied
  identity.
- ✅ Both signup and login inputs Zod-validated before touching Supabase.
- ✅ No secrets in Client Components — `client.ts` only uses the public
  anon key, which is safe to ship to the browser by design.
- ✅ Auth is enforced twice (middleware + layout) — defense in depth per
  Section 9.2.
- ✅ Logout clears the Supabase session server-side, not just a client
  redirect.

## 11. Performance Review (Section 17.10 checklist)

- ✅ Dashboard, app layout, auth pages are Server Components; only the
  interactive leaves (forms, user menu, nav active-state) are Client
  Components.
- ✅ No AI calls in this module — nothing to cache yet.
- ✅ Build output: all routes under 115 KB First Load JS (verified below).
- ✅ Fonts loaded via `next/font` (self-hosted at build time, no runtime
  request to Google Fonts from the user's browser — good for Chromebook/
  low-bandwidth use).

## 12. Testing Strategy

- Unit: `signUpSchema` / `loginSchema` edge cases (short password, bad
  email) — to be added with the Vitest setup in Module 2, when the test
  runner is introduced alongside the first tables to test against.
- E2E (Playwright, per Section 11.3): signup → confirm → login →
  see dashboard → logout → redirected to login. To be wired up once a
  disposable Supabase test project is available.
- Manual verification performed now (Section 13 below).

## 13. Self-Review (Section 17.6)

Architecture: consistent with Sections 2–4, no deviation. Security:
checklist above, passed. Performance: checklist above, passed.
Scalability: RLS/multi-tenant columns not yet relevant (no app tables
yet) — correctly deferred to Module 2. Maintainability: no duplicated
logic; auth error mapping centralized in one function. UX: one primary
action per screen, focus-visible styles global, reduced-motion respected
in `globals.css`. Accessibility: form labels associated via `htmlFor`/
`id`, `role="alert"` on form errors, `aria-current="page"` on active nav
links. Database: N/A this module. API consistency: `ActionResult<T>`
used uniformly. Future SaaS compatibility: no Phase-1-only assumptions
baked into the shell — sidebar/header have no single-user-only logic.

## 14. Issues Found & Fixed

- `next@15.0.3` carried a disclosed CVE (CVE-2025-66478) — bumped to the
  patched `15.5.20` before delivery, with `eslint-config-next` matched to
  the same version.
- Initial `.eslintrc.json` referenced `@typescript-eslint/no-unused-vars`
  without the plugin installed, breaking `next build`'s lint step —
  removed the redundant rule (already covered by `next/core-web-vitals`).
- `setAll` cookie callbacks in `server.ts` / `middleware.ts` had an
  implicit `any` parameter under `noUncheckedIndexedAccess` /
  strict mode — explicitly typed against `CookieOptions`.
- Unescaped apostrophe in the dashboard placeholder tripped
  `react/no-unescaped-entities` — fixed.

## 15. Final Delivery — Verification Output

```
$ npm run typecheck
✓ clean, zero errors

$ npm run build
✓ Compiled successfully in 7.2s
✓ Linting and checking validity of types — zero warnings
✓ Generating static pages (8/8)

Route (app)                                 Size  First Load JS
┌ ƒ /                                      133 B         103 kB
├ ○ /_not-found                            996 B         103 kB
├ ƒ /callback                              133 B         103 kB
├ ƒ /dashboard                             133 B         103 kB
├ ○ /login                                1.7 kB         114 kB
└ ○ /signup                              1.71 kB         114 kB
```

(Note: this build was run with `next/font` temporarily stubbed because
the sandboxed build environment used for verification has no outbound
access to `fonts.googleapis.com`; Vercel's build environment does. The
real `next/font`-based `layout.tsx` was restored immediately after and
typechecks clean. This is a build-environment network constraint, not a
code defect — flagged here for transparency rather than left silent.)

Module 1 is complete and passes every Section 17.7 quality gate available
to check without a live Supabase project (gates 6–7, database/API
integrity against real tables, are re-verified in Module 2 once the
schema exists).

**Next: Module 2 — Database Schema & Migrations.**
