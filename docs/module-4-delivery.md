# Module 4 — Contact Management

Delivered under Master Specification v1.1.0. Order follows Section 17.12.

## 0. Dependency Impact Assessment & Technical Debt Review

Recorded in full as DL-008 before any Module 4 code was written. Summary:
no schema/interface changes required; `npm outdated` re-run confirmed no
further silent dependency drift since Module 3's DL-007 fix; five open
technical-debt items catalogued (none blocking); three major-version
dependency upgrades (Next.js 16, React 19, Zod 4) identified and
deliberately deferred pending explicit approval, since the frozen
architecture instruction treats these as breaking-change-risk decisions,
not routine bumps. No genuine architectural flaw found — proceeded
directly to implementation as instructed.

## 1. Functional Specification

Contact CRUD, list view, detail profile (facts/AI split, matching
Module 3's pattern), company linking via `contact_companies` — the
piece of Master Spec's Contact Page section that had no analog in
Module 3: "If the contact changes companies, the relationship stays."
Matches Section 12's Module 4 description exactly.

## 2. UX/UI Specification

- **List page** (`/contacts`): search + role filter, `ContactCard` grid,
  same empty-state distinction as Module 3's company list.
- **Profile page** (`/contacts/[id]`): two-column, matching Module 3's
  company profile layout for consistency — left column stacks a Timeline
  (honest empty state, Module 7 populates it) above a new **Company
  history** section rendering every `contact_companies` row, current one
  visually distinguished with a green "Current" pill; right column keeps
  the Facts/AI split.
- **Create/edit form**: mirrors `CompanyForm`'s sectioned layout (facts →
  company link → preferences → notes). The company selector is a plain
  `<select>` populated from a server-fetched company list — changing it
  is explicitly labeled ("Changing this preserves the contact's history
  at their previous company") so the behavior isn't a surprise.

## 3. Database Changes

None — `contacts` and `contact_companies` already existed from Module 2.

## 4. API Contracts

Documented in `docs/API.md`'s Module 4 section (added ahead of this
implementation, per DL-008). Six actions: `getContacts`, `getContact`,
`createContact`, `updateContact`, `deleteContact`,
`linkContactToCompany` — the last one, and the shared internal
`syncContactCompanyLink` helper it and `createContact`/`updateContact`
all call, is the one piece of real business logic in this module beyond
straightforward CRUD.

## 5. TypeScript Interfaces

`src/types/contact.ts` — `Contact`/`ContactInsert`/`ContactUpdate`
re-exported from `database.ts` (same rule as `company.ts`),
`ContactWithCompany`, `ContactCompanyHistoryEntry`, label maps, filters.

## 6. Folder Structure

```
src/types/contact.ts
src/lib/validators/contact.ts
src/actions/contacts.ts
src/components/contacts/
  contact-card.tsx
  contact-filters.tsx
  contact-form.tsx
  contact-facts.tsx
  contact-ai.tsx
  contact-timeline.tsx
  contact-history.tsx
  contact-deactivate-button.tsx
src/app/(app)/contacts/page.tsx
src/app/(app)/contacts/new/page.tsx
src/app/(app)/contacts/[id]/page.tsx
src/app/(app)/contacts/[id]/edit/page.tsx
```

Matches Master Spec Section 4.

## 7. Server Actions

All six in `src/actions/contacts.ts`. A documented, deliberate
implementation choice worth restating here: **no embedded
(`.select("*, company:companies(...)")`) Supabase queries** anywhere in
this file. `database.ts`'s generated table types carry `Relationships:
[]` (Module 2's introspection-based generator never extracted real FK
relationship metadata — a known limitation tracked since Module 2 and
re-confirmed still open in DL-008's technical debt review). Supabase's
embedded-select type inference depends on that metadata; without it, an
embedded select would either fail to typecheck or require a type
assertion to force it through. Per this delivery's explicit instruction
not to use type assertions unless there's no viable alternative — there
was one: contact + company + history data is assembled from separate,
fully-typed queries and joined in application code (`getContacts`,
`getContact`). This is a real trade-off (more round trips than a single
embedded query) but zero type-safety compromise, and is called out
in-code as revisitable once `database.ts` gets real Relationships data.

## 8. Components

`ContactCard`, `ContactFilters` (Client), `ContactForm` (Client, shared
create/edit, takes a `companies` prop rather than fetching client-side),
`ContactFacts` (Server), `ContactAI` (Server), `ContactTimeline`
(Server, empty state), `ContactHistory` (Server, renders
`contact_companies` rows), `ContactDeactivateButton` (Client).

## 9. Validation

`contactCreateSchema`, `contactUpdateSchema`, `contactFiltersSchema`,
`contactIdSchema`, `linkContactSchema` in
`src/lib/validators/contact.ts`. Same empty-string-to-null coercion
pattern as `company.ts`. `company_id`/`role_at_company` are validated
but deliberately excluded from the direct `contacts` insert/update
payload — they drive `syncContactCompanyLink` instead (see Section 7).

## 10. Security Review (Section 17.9 checklist)

- ✅ Every action re-derives session from `createClient()`; RLS is the
  enforcement boundary, re-proven live with this module's actual query
  shapes (Section 15).
- ✅ Every input Zod-validated before any Supabase call.
- ✅ `contact_companies`' subquery-based RLS policy (`contact_id IN
  (SELECT id FROM contacts WHERE user_id = auth.uid())`, from Module 2)
  verified live under a second user's session: zero rows visible,
  confirming the indirect-ownership policy pattern holds under Module
  4's real write patterns, not just Module 2's original proof.
- ✅ `deleteContact` is a soft delete, consistent with DL-006's reasoning
  applied to contacts.
- ✅ No new secret-holding code path.

## 11. Performance Review (Section 17.10 checklist)

- ✅ List/detail pages are Server Components, no client-fetch waterfall.
- ✅ `getContacts` batches its company lookups into one `IN (...)` query
  rather than one query per contact (N+1 avoided).
- ✅ `getContact`'s history + company lookups: two additional queries
  beyond the contact row itself (history rows, then a batched company
  lookup) — three total round trips for a full profile. Documented as
  the deliberate trade-off from Section 7's embedded-query decision;
  acceptable at Phase 1 scale, revisit once real Relationships metadata
  makes a single embedded query both correct and type-safe.
- ✅ Route sizes: `/contacts` 1.71 kB, `/contacts/[id]` 1.45 kB,
  `/contacts/new` 124 B, `/contacts/[id]/edit` 124 B — consistent with
  Module 3's budget, no regression.

## 12. Testing Strategy

Executed now:
1. `tsc --noEmit` — full accumulated codebase, clean.
2. `next build` — zero errors/warnings, all 14 routes verified.
3. `npm run lint` — zero warnings.
4. **Live database verification of the company-relocation logic** — the
   actual behavior this module adds beyond Module 3's CRUD pattern: a
   contact was created linked to Company A, then moved to Company B
   using the exact sequence `syncContactCompanyLink` performs (close out
   the old current row with `ended_at` set, upsert the new company's row
   as current, update `contacts.primary_company_id`). Verified the full
   history — both the closed Company A row and the current Company B
   row — survives and is queryable, exactly matching the "relationship
   stays" requirement.
5. Live RLS re-verification for `contact_companies` under a second
   user's session — zero rows visible.
6. **Live discovery, not assumed**: tested what happens when a company
   referenced in `contact_companies` is hard-deleted (bypassing the
   app's own soft-delete). Confirmed the CASCADE removes that specific
   history row while the contact itself survives — recorded as DL-009
   rather than silently left undiscovered or silently "fixed" outside an
   approved schema change.

Deferred (per `docs/Testing.md`'s plan, unchanged from Module 3):
Vitest coverage for the contact validators and `syncContactCompanyLink`'s
branching logic; a Playwright flow covering create → link → relocate →
verify history.

## 13. Self-Review (Section 17.6)

Architecture: consistent with Sections 2–4; the embedded-query avoidance
is a documented, justified deviation from what a "normal" Supabase app
might do, not an unexplained one. Database: unchanged; DL-009's finding
recorded rather than silently patched or silently ignored. API:
`ActionResult<T>` uniform across all six actions. Performance: checklist
above, passed, with the one accepted trade-off documented. Security:
checklist above, passed, proven live. Scalability: `org_id` already
present on both `contacts` and `contact_companies` from Module 2.
Maintainability: `syncContactCompanyLink` is the single implementation
of relocate-preserving-history logic, called from both `createContact`
and `linkContactToCompany`/`updateContact` rather than duplicated.
Accessibility: same patterns as Module 3 (labeled inputs, native
selects, keyboard-operable confirm). Developer Experience: `Contact`/
`ContactUpdate` types trace to `database.ts`; the no-embedded-query
constraint and its reasoning is documented in-code, not just in this
delivery doc, so a future contributor hits the explanation right where
they'd be tempted to "simplify" it into an embedded select. User
Experience: one primary action per screen; the company-change field's
inline explanation prevents a surprising data-loss-looking moment when a
contact's company field is edited.

## 14. Issues Found & Fixed

No genuine architectural flaws or dependency-version breaks this module
(DL-007's fixes from Module 3 held — `npm outdated` confirmed no further
drift, per DL-008). Two implementation bugs caught by TypeScript before
they could ship, both fixed immediately:
1. A malformed placeholder type on `getContacts`'s company lookup Map
   (`Contact["source"] extends never ? never : string` — leftover from
   drafting) — replaced with the correct `Pick<Company, "id" | "name" |
   "company_type">`.
2. Inconsistent Map value types between `getContacts` and `getContact`'s
   otherwise-identical company-lookup pattern — unified to the same
   `Pick<Company, ...>` type in both places.

One genuine discovery, not a bug: DL-009's `contact_companies` CASCADE
behavior under a hypothetical hard company delete — investigated live,
documented, deliberately not silently patched (a schema change here
needs the same explicit-approval treatment as any other breaking change,
per this delivery's own instructions).

## 15. Final Delivery — Verification Output

```
$ npx tsc --noEmit
(clean, zero errors — full accumulated codebase, Modules 1-4)

$ npm run lint
(clean, zero warnings)

$ npm run build
✓ Compiled successfully in 24.3s
✓ Generating static pages (12/12)

Route (app)                                 Size  First Load JS
├ ƒ /contacts                            1.71 kB         114 kB
├ ƒ /contacts/[id]                       1.45 kB         114 kB
├ ƒ /contacts/[id]/edit                    124 B         112 kB
├ ƒ /contacts/new                          124 B         112 kB
(all other routes unchanged from Module 3 — no regression)

$ (live company-relocation proof, authenticated, under RLS)
Created contact "Jordan Reyes" linked to Acme DSP Logistics (current)
Relocated to Lone Star Freight via the exact syncContactCompanyLink
  sequence the Server Action performs:
    Acme row  → is_current=false, ended_at=2026-07-20 (preserved)
    Lone Star row → is_current=true, started_at=2026-07-20 (new)
    contacts.primary_company_id → Lone Star Freight
Full history queryable: both rows present, correctly ordered.

$ (RLS re-verification on contact_companies, second user session)
SELECT count(*) FROM contact_companies; → 0

$ (DL-009 discovery — hard delete of a linked company)
DELETE FROM companies WHERE id = <Acme>;
→ contact_companies row for Acme removed (CASCADE)
→ contact itself survives, primary_company_id unaffected (already
  pointing at Lone Star)
→ recorded as a documented, deferred finding, not silently patched
```

Module 4 is complete, passes every applicable Section 17.7 quality gate,
and its core new capability — company-change history preservation — is
verified against the real schema with the exact sequence the shipped
code executes. Backward compatibility with Modules 1–3 confirmed by a
full-codebase rebuild with zero regressions.

**Next: Module 5 — Lead Import.**
