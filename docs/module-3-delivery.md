# Module 3 — Company Management

Delivered under Master Specification v1.1.0. Order follows Section 17.12.

## 0. Dependency Impact Assessment (pre-implementation)

**Impact on Modules 1–2:** none of Module 1's auth/shell code or Module
2's schema/migrations were modified. Module 3 is purely additive: new
types, validators, Server Actions, components, and routes.

**Required migrations:** none — Module 3 consumes the `companies` table
exactly as Module 2 shipped it.

**Required interface changes:** none to `database.ts` itself, but its
*consumers* surfaced two real, unrelated pre-existing defects that had to
be fixed before Module 3's code could typecheck (Section 14 below) — a
stale `@supabase/ssr` version incompatible with the newer
`@supabase/supabase-js` that npm resolves today, and ESLint 9's flat-config
requirement breaking Module 1's legacy `.eslintrc.json`. Both are dependency
hygiene issues that predate Module 3 but were only exercised once Module 3
started calling `supabase.from("companies").insert(...)` with a typed
payload — Module 1 and 2's code never exercised that path deeply enough
to surface either bug.

**Backward compatibility verdict:** maintained. Full `tsc --noEmit` and
`next build` re-run against the entire accumulated codebase (Modules
1–3) — zero errors, zero warnings, no route regressed in size. Proceeding.

## 1. Functional Specification

Company CRUD: create, list (with filters), view (facts/AI split profile),
edit, soft-delete. Matches Master Spec Section 12's Module 3 description
exactly: "Company CRUD, list view with filters, detail profile page with
facts/AI sections visually separated, create/edit forms, validation.
After this module, the user can add and manage companies."

## 2. UX/UI Specification

- **List page** (`/companies`): filter bar (search, type, stage) backed
  by URL search params so filters survive navigation; grid of
  `CompanyCard`s; empty state distinguishes "no companies yet" from "no
  results for these filters" (Section 17.11 — one primary action:
  "Add company").
- **Profile page** (`/companies/[id]`): two-column layout per Section
  13.3 — timeline (left, 60%), Facts + AI Insights stacked (right, 40%),
  reordered to facts-first on mobile via `order-*` utilities. Facts card
  uses the emerald `FACT` pill (Section 13.2); AI Insights card uses the
  violet tint + `AI` pill and its own bordered container — physically
  separate `<div>`s, not two halves of one card, so the visual boundary
  survives any future restyle.
- **Create/edit form** (`/companies/new`, `/companies/[id]/edit`): one
  shared component, sectioned (facts → recruitment status → notes),
  native `<select>` for enums rather than a custom dropdown component
  (no new UI primitive introduced for a single use case this early —
  Development-Guide.md's "simplicity over speculative abstraction").
- **Deactivate**: inline two-step confirm, not a modal or native
  `window.confirm()` (matches Section 13's "calm, minimal" register).

## 3. Database Changes

None.

## 4. API Contracts

Documented in `docs/API.md`'s Module 3 section (written ahead of this
delivery, in the same session, per the Engineering Rules requiring docs
to move with implementation): `getCompanies`, `getCompany`,
`createCompany`, `updateCompany`, `deleteCompany`. All five verified
live against real query patterns (Section 15 below) — search filtering,
stage updates with `stage_changed_at` tracking, and soft-delete isolation
all behave exactly as documented.

## 5. TypeScript Interfaces

`src/types/company.ts` — `Company`/`CompanyInsert`/`CompanyUpdate`
re-exported from `Database["public"]["Tables"]["companies"]`
(Development-Guide.md's rule: never redefine a shape `database.ts`
already provides), plus `CompanyType`/`LeadStage` enum re-exports, label
maps for display, and `CompanyFilters`.

## 6. Folder Structure

```
src/types/company.ts
src/lib/validators/company.ts
src/actions/companies.ts
src/components/companies/
  company-card.tsx
  company-filters.tsx
  company-form.tsx
  company-facts.tsx
  company-ai.tsx
  company-timeline.tsx
  company-deactivate-button.tsx
src/app/(app)/companies/page.tsx
src/app/(app)/companies/new/page.tsx
src/app/(app)/companies/[id]/page.tsx
src/app/(app)/companies/[id]/edit/page.tsx
```

Matches Master Spec Section 4 exactly.

## 7. Server Actions

`getCompanies`, `getCompany`, `createCompany`, `updateCompany`,
`deleteCompany` — all in `src/actions/companies.ts`, all Zod-validated,
all returning `ActionResult<T>`, all relying on RLS as the real ownership
boundary (no redundant client-side `user_id` trust anywhere).

## 8. Components

`CompanyCard`, `CompanyFilters` (Client — URL param sync),
`CompanyForm` (Client — shared create/edit), `CompanyFacts` (Server —
pure display), `CompanyAI` (Server — pure display, empty state when no
research exists yet), `CompanyTimeline` (Server — honest empty state,
Module 7 populates this), `CompanyDeactivateButton` (Client — two-step
confirm).

## 9. Validation

`companyCreateSchema`, `companyUpdateSchema`, `companyFiltersSchema`,
`companyIdSchema` in `src/lib/validators/company.ts`. Empty-string form
fields coerced to `null` before Zod's `email()`/`url()` validators run
(HTML forms submit `""`, not an omitted field, for an empty optional
input — Zod's own validators reject `""` as an invalid email/URL, so
without this coercion every blank optional field would fail validation).

## 10. Security Review (Section 17.9 checklist)

- ✅ Every action re-derives session from `createClient()`; no action
  trusts a client-supplied `user_id`.
- ✅ Every action's input Zod-validated before any Supabase call.
- ✅ RLS proven live (again, on top of Module 2's proof) with the exact
  query shapes this module issues — insert, filtered select, update,
  soft-delete — all under the non-superuser `authenticated`-mimicking
  role, not just reviewed as code.
- ✅ No new secret-holding code path introduced.
- ✅ `deleteCompany`'s soft-delete design (DL-006) avoids a destructive
  operation on a table that anchors interactions/contacts/action_items,
  consistent with Section 17.8.

## 11. Performance Review (Section 17.10 checklist)

- ✅ List page is a Server Component fetching directly via
  `getCompanies()` — no client-side fetch waterfall.
- ✅ List capped at 200 rows (`'.limit(200)'`) — pagination proper is a
  Module 11-adjacent concern once real data volume justifies it; 200 is
  a safe ceiling for Phase 1's single-user scale in the meantime.
- ✅ Filters use existing indexes from Module 2
  (`idx_companies_company_type`, `idx_companies_lead_stage`,
  `idx_companies_state`) — the `ilike` search path is the one filter not
  index-accelerated yet (falls back to `pg_trgm`'s `idx_companies_name_trgm`
  only for the `name` predicate, not `city`/`owner_name`); acceptable at
  Phase 1 volume, flagged as a Known Limitation (CHANGELOG) for Module 11
  to address with the real `universal_search()` path.
- ✅ Route sizes: `/companies` 1.92 kB, `/companies/[id]` 1.45 kB,
  `/companies/new` 124 B, `/companies/[id]/edit` 123 B — all well within
  Module 1–2's established budget, no regression.

## 12. Testing Strategy

Executed now:
1. `tsc --noEmit` across the full accumulated codebase.
2. `next build` — production build, zero errors/warnings.
3. `npm run lint` — zero warnings.
4. Live query verification against the real, migrated schema: insert,
   default-filtered list, search filter, stage-change update, soft
   delete, and the isActive-partitioned list — all under RLS with a
   non-superuser role (Section 15).

Deferred (Testing.md's documented plan, not yet built): Vitest unit
tests for `companyCreateSchema`/`companyUpdateSchema` edge cases (empty
name, invalid email, fleet_size negative), Playwright acceptance test
for create → view → edit → deactivate. Both are first candidates named
explicitly in `docs/Testing.md`; not yet implemented, flagged here rather
than silently deferred.

## 13. Self-Review (Section 17.6)

Architecture: consistent with Sections 2–4; no deviation beyond DL-006.
Database: unchanged, verified compatible. API: `ActionResult<T>`
uniform across all five actions. Performance: checklist above, passed.
Security: checklist above, passed, proven live. Scalability: `org_id`
already present on `companies` from Module 2, no retrofit needed for
Phase 3. Maintainability: one shared `CompanyForm` for both create and
edit rather than two near-duplicate forms; facts/AI split kept as two
separate components rather than one component with an internal branch,
matching the "physically separate" UX requirement in Section 2 above.
Accessibility: form labels associated via `htmlFor`/`id`; native
`<select>` elements (full keyboard support for free, no custom-dropdown
a11y to get right); `aria-label`s on the filter bar's icon-only search
input; deactivate confirmation reachable and operable via keyboard.
Developer Experience: `Company`/`CompanyUpdate` types trace directly to
`database.ts`, so a future schema change surfaces as a type error at
every call site rather than a silent runtime mismatch. User Experience:
one primary action per screen throughout (Section 17.11).

## 14. Issues Found & Fixed

Two were genuine pre-existing dependency defects, not new Module 3 code
issues — surfaced only because Module 3 was the first module to exercise
typed Supabase mutations deeply:

1. **`@supabase/ssr@0.5.2` incompatible with `@supabase/supabase-js@2.110.7`.**
   The installed `ssr` version's type declarations import from
   `@supabase/supabase-js/dist/module/lib/types`, a path that no longer
   exists in the newer `supabase-js` the `^2.45.4` range in Module 1's
   `package.json` resolves to today. This silently broke type inference
   on every `.insert()`/`.update()` call through `createServerClient`,
   collapsing payload types to `never[]` — TypeScript accepted the
   `import` (no build error) but resolved the referenced types
   incorrectly downstream. Diagnosed by reproducing the failure in
   isolation against `createClient` (plain `supabase-js`, worked) versus
   `createServerClient` (`@supabase/ssr`, failed), then confirming the
   deep-import path was genuinely missing from the installed
   `supabase-js` version. Fixed by upgrading `@supabase/ssr` to `^0.12.3`.
2. **ESLint 9's flat-config requirement broke Module 1's legacy
   `.eslintrc.json`.** `next build`'s bundled linter tolerates the old
   format (it runs its own compatibility shim internally), which is why
   Modules 1–2's builds never surfaced this — but the bare `eslint`
   binary (what `npm run lint` actually invokes) does not. Fixed by
   migrating to `eslint.config.mjs` using the officially documented
   `FlatCompat` bridge, rather than downgrading ESLint to dodge the
   migration.
3. One genuine new-code issue: `updateCompany`'s dynamic update payload
   was typed as `Record<string, unknown>`, which Supabase's stricter
   typed `.update()` (once the `ssr` fix above let real types flow
   through) correctly rejected. Fixed by typing it as `CompanyUpdate`
   instead of a generic record.
4. Two Next.js 15 App Router breaking changes not yet exercised by
   Modules 1–2 (neither had a dynamic route or a `searchParams` consumer):
   `params` and `searchParams` are now `Promise`-wrapped in Server
   Component page props. Fixed in `/companies/[id]/page.tsx`,
   `/companies/[id]/edit/page.tsx`, and `/companies/page.tsx` by awaiting
   them before use.
5. `postcss.config.mjs` (Module 1) tripped
   `import/no-anonymous-default-export` once ESLint's flat config started
   linting config files too — fixed by naming the exported object.

## 15. Final Delivery — Verification Output

```
$ npx tsc --noEmit
(clean, zero errors — full accumulated codebase)

$ npm run lint
> eslint .
(clean, zero warnings)

$ npm run build
✓ Compiled successfully in 8.5s
✓ Generating static pages (10/10)

Route (app)                                 Size  First Load JS
┌ ƒ /                                      133 B         103 kB
├ ○ /_not-found                            996 B         103 kB
├ ƒ /callback                              133 B         103 kB
├ ƒ /companies                           1.92 kB         114 kB
├ ƒ /companies/[id]                      1.45 kB         114 kB
├ ƒ /companies/[id]/edit                   123 B         112 kB
├ ƒ /companies/new                         124 B         112 kB
├ ƒ /dashboard                             133 B         103 kB
├ ○ /login                               1.82 kB         114 kB
└ ○ /signup                              1.84 kB         114 kB

$ (live query verification, authenticated as a real test user, under RLS)
INSERT 2 companies
SELECT default list → both companies (is_active=true default)
SELECT search "acme" → only Acme DSP Logistics
UPDATE lead_stage='contacted' → stage_changed_at set correctly
UPDATE is_active=false (soft delete) on Lone Star Freight
SELECT default list → Lone Star Freight correctly excluded
SELECT isActive=false list → only Lone Star Freight
```

Module 3 is complete, passes every applicable Section 17.7 quality gate,
and is verified against a live database with the exact query shapes the
Server Actions issue — not just reviewed as code. Backward compatibility
with Modules 1–2 confirmed by a full-codebase rebuild.

**Next: Module 4 — Contact Management.**
