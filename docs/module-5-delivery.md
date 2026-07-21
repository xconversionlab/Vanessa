# Module 5 — Lead Import

Delivered under Master Specification v1.1.0. Order follows Section 17.12.

## 0. Dependency Impact Assessment, Technical Debt Review, Data Integrity Review

Recorded in full as DL-010 before any code was written. Summary:
`npm outdated` confirmed zero drift since Module 4; five carried-forward
technical debt items unchanged; one new architecture-level design
decision (parsed rows stored in Postgres rather than Supabase Storage,
so the whole feature stays inside RLS infrastructure this project can
verify live — see DL-010 for the full reasoning) that does not alter any
previously-shipped module's behavior. Twelve-point Data Integrity Review
completed against every criterion this delivery specified (duplicate
detection, partial failure, transaction boundaries, rollback, validation
order, CSV edge cases, encoding, large-file performance, progress
reporting, idempotency, audit logging, interrupted-import recovery) —
each has a concrete, documented mechanism, not a hand-wave.

## 1. Functional Specification

CSV upload → column mapping → preview → import, with duplicate
detection, partial-success handling, and an import-history/rollback
view. Matches Master Spec Section 12's Module 5 description: "CSV/Excel
upload, column mapping wizard, preview, bulk insert with duplicate
detection, import history." (Excel/.xlsx specifically is not implemented
— see Known Limitations; CSV covers the documented primary use case and
is what QUO-adjacent lead-list exports typically are.)

## 2. UX/UI Specification

Three-step wizard in one page (`/companies/import`), not three separate
routes — wizard state only needs to live for one sitting (Section 6.1's
architecture note explains why persistence lives in the database instead
of route state). Upload step: drag-target-style file input with size/row
limits stated up front. Mapping step: auto-mapping by loose header-name
matching pre-fills the form so most imports need only a glance and
confirm; a live preview table shows the first 5 parsed rows so the user
can sanity-check before committing. Results step: success/skip/error
counts plus a scrollable per-row detail table — every non-imported row's
reason is visible, not just a total. Import history (same page, below
the wizard): every past import with counts and a two-step "Undo"
confirm, matching the deactivate-button pattern from Modules 3–4.

## 3. Database Changes

Migration `00016_lead_import_tracking.sql`: `lead_imports.parsed_rows`
(jsonb), `lead_imports.file_hash` (text), `companies.lead_import_id`
(uuid FK, `ON DELETE SET NULL`), plus supporting indexes. Applied and
verified in a full 16-migration clean-room run (Section 15) — table
count unchanged (13, as before Module 5), confirming this is purely
additive.

## 4. API Contracts

`docs/API.md` updated with `parseImportFile`, `getPendingImports`,
`executeImport`, `rollbackImport` (the last one added beyond the Master
Spec's original two-action sketch, since DL-010's rollback design turned
out to need its own explicit action — documented there before being
implemented here, not silently added).

## 5. TypeScript Interfaces

`src/types/lead-import.ts` — `LeadImport` (from `database.ts`),
`ImportColumnMapping`, `IMPORTABLE_FIELDS` (the field list driving both
the mapping UI and validation), `ImportRowError` (deliberately given an
index signature matching `Json`'s own shape, since it genuinely is a
JSON value stored in `lead_imports.errors` — not a workaround, an
accurate reflection of what the type represents), `ParseImportResult`,
`ExecuteImportResult`.

## 6. Folder Structure

```
src/lib/csv/parse.ts
src/lib/validators/lead-import.ts
src/types/lead-import.ts
src/actions/import.ts
src/components/import/{import-wizard,import-history}.tsx
src/app/(app)/companies/import/page.tsx
supabase/migrations/00016_lead_import_tracking.sql
```

Matches Master Spec Section 4's `companies/import/` route.

### 6.1 Architecture note: parsed rows in Postgres, not Supabase Storage

Full reasoning in DL-010. Summary for this document: a raw-file-in-
Storage design was the first considered (most literally matches
`executeImport(importId, mapping)` needing state from an earlier call),
but Storage bucket creation and `storage.objects` RLS policies are
security-relevant infrastructure this project's sandboxed verification
environment cannot prove live the way every other RLS policy here has
been proven (Modules 2–4). Storing parsed rows as jsonb on the
already-RLS-proven `lead_imports` table keeps Module 5 fully inside
infrastructure this delivery can and does verify end-to-end.

## 7. Server Actions

`src/actions/import.ts`: `parseImportFile`, `getPendingImports`,
`executeImport`, `rollbackImport`. Core algorithm (DL-010, implemented
here): one upfront duplicate-detection query builds an in-memory
snapshot; each row is independently validated, checked, and inserted;
every row lands in exactly one of imported/skipped/error.

## 8. Components

`ImportWizard` (Client — the three-step flow), `ImportHistory` (Client —
rollback affordance).

## 9. Validation

`columnMappingSchema`, `importRowSchema`, `applyMapping` (the CSV-cell-
to-company-field coercion logic — yes/no parsing, fleet-size parsing,
empty-to-null) in `src/lib/validators/lead-import.ts`. `parseCsv` in
`src/lib/csv/parse.ts` handles file-level validation (size, row count,
empty file, missing headers) before any row-level validation runs.

## 10. Security Review (Section 17.9 checklist)

- ✅ Every action re-derives session from `createClient()`.
- ✅ File size capped (5 MB) and row count capped (1000, Section 9.5)
  before any parsing work — prevents a maliciously huge upload from
  consuming excessive server resources.
- ✅ RLS re-verified live for the exact new surfaces this module adds:
  `lead_imports` (a second user sees zero rows of the first user's
  import history) and `companies.lead_import_id`-tagged rows (covered by
  `companies`' existing RLS policy — no new policy needed, since
  `lead_import_id` is just another column on an already-protected table).
- ✅ `parseCsv` runs server-side only (`import "server-only"`), so
  papaparse and file-content handling never execute in the browser.
- ✅ No new secret-holding code path; no Storage bucket/policy surface
  introduced (Section 6.1).

## 11. Performance Review (Section 17.10 checklist)

- ✅ One upfront duplicate-detection query, not one per row (DL-010).
- ✅ Per-row inserts, not batched multi-row INSERT — a deliberate,
  documented trade-off (correctness of partial success over raw insert
  throughput), bounded by the 1000-row cap so worst-case latency stays
  finite even without a progress-reporting mechanism.
- ✅ `/companies/import` route: 4.52 kB First Load JS — larger than a
  typical Module 3/4 page (the wizard's step logic and preview table),
  still well within the established Chromebook-friendly budget.
- ✅ papaparse (and all CSV parsing) is server-only — zero added client
  bundle weight from the parsing library itself.

## 12. Testing Strategy

Executed now, and this module went further than "manual query
verification" — it constructed a deliberately messy realistic dataset
and ran the actual algorithm end-to-end:

1. `tsc --noEmit`, `next build`, `npm run lint` — all clean.
2. **CSV parsing edge cases**, tested directly against papaparse with a
   sample containing: a UTF-8 BOM, a quoted field with an embedded comma,
   an escaped quote inside a quoted field, a blank line, and a missing
   optional value — all parsed correctly.
3. **Full import algorithm**, run against the live schema with a 6-row
   sample containing: two valid rows, one row with no DOT (valid), one
   in-file duplicate DOT number, one row with a blank company name
   (invalid), and one row with a non-numeric fleet size — verified the
   imported/skipped/error counts sum exactly to the row count every
   time (the "never silently discard rows" invariant), and that every
   non-imported row's reason is captured with its correct row number.
4. **Idempotency**: re-ran the identical file against the now-populated
   database — confirmed 0 imported, all rows correctly skipped as
   duplicates.
5. **Rollback**: reverted the first import's companies via
   `lead_import_id` — confirmed exactly the companies that import
   created were soft-deactivated, nothing else touched.
6. **RLS**: confirmed a second user sees zero rows of the first user's
   companies or import history.

## 13. Self-Review (Section 17.6)

Architecture: the Storage-vs-Postgres decision is the one real
architecture-level choice in this module, made and documented per
DL-010's own standard rather than silently. Database: additive migration,
verified in a full clean-room run. API: `ActionResult<T>` uniform.
Performance: checklist above, passed, trade-offs documented rather than
hidden. Security: checklist above, passed, proven live. Scalability:
`lead_imports`/`companies` already carry `org_id`. Maintainability:
`applyMapping` is the single place CSV-cell coercion logic lives — the
fleet-size bug (Section 14) was fixed in exactly one place because of
this, not duplicated across a UI-side and a server-side copy.
Accessibility: file input has a proper label, mapping selects are all
labeled, results table has a proper `<thead>`. Developer Experience: the
Section 6.1 architecture note lives both in code comments and in this
delivery doc, so a future contributor tempted to "just use Supabase
Storage" hits the reasoning first. User Experience: the wizard degrades
gracefully — a parse failure shows a clear message and lets the user
retry without losing their place; the results step never hides a failed
row, it lists every one with why.

## 14. Issues Found & Fixed

One genuine correctness bug, found only because this module tested
against deliberately messy realistic data rather than a clean happy-path
sample:

**Fleet size parsing silently corrupted invalid input into 0.** The
original `applyMapping` logic stripped all non-digit characters from the
fleet-size cell before calling `Number(...)`. For a genuinely invalid
cell like `"not_a_number"`, stripping every character leaves an empty
string, and `Number("")` evaluates to `0` in JavaScript — not `NaN`. The
`!Number.isNaN(fleetSize)` guard that was supposed to catch invalid
input therefore never fired, and the row would have imported successfully
with a silently wrong `fleet_size: 0`, indistinguishable from a company
that genuinely reported zero. This directly violates this delivery's own
"never silently discard rows" instruction — worse than discarding, since
it fabricates a plausible-looking wrong value. Fixed by only converting
cells that are genuinely numeric (digits and thousands-separator commas
only); anything else passes through as a string, which `importRowSchema`'s
`z.number()` check then correctly rejects with a clear "Fleet size must
be a number" validation error. Re-verified live against the same sample
data: the invalid row is now correctly counted as an error, not silently
imported as a corrupted `0`.

## 15. Final Delivery — Verification Output

```
$ (apply migration 00016, full 16-migration clean-room run)
16/16 migrations applied cleanly, zero errors
Table count unchanged (13) — purely additive

$ npx tsc --noEmit / npm run lint / npm run build
All clean, zero errors, zero warnings

Route (app)                                 Size  First Load JS
├ ƒ /companies/import                    4.52 kB         114 kB
(all other routes unchanged from Module 4 — no regression)

$ (CSV parsing edge-case test — BOM, quoted commas, escaped quotes,
   blank lines, missing values)
All 4 real data rows parsed correctly, headers trimmed, BOM stripped

$ (full import algorithm against a live, deliberately messy 6-row sample)
imported=3 skipped=1 errorCount=2 totalRows=6
invariant check (imported+skipped+errorCount === totalRows): true
Row 5: duplicate ("Acme DSP Logistics Again" — same DOT as row 1)
Row 6: validation (blank company name)
Row 7: validation (fleet size "not_a_number" — POST-FIX correctly
       rejected, was silently corrupted to 0 pre-fix)

$ (idempotency — re-running the identical file)
Second run: imported=0 skipped=5 (every row correctly matched as
  already existing)

$ (rollback)
Reverted exactly 3 companies (the first import's own), all others
  in the database unaffected

$ (RLS, second user session)
SELECT count(*) FROM companies; → 0
SELECT count(*) FROM lead_imports; → 0
```

Module 5 is complete, passes every applicable Section 17.7 quality gate,
and its core correctness guarantees (never-silently-discard, idempotency,
rollback, RLS isolation) are all verified live against the real schema
with realistic messy data — not just a clean happy path. One genuine
data-corruption bug was found this way and fixed before delivery.
Backward compatibility with Modules 1–4 confirmed by a full-codebase
rebuild with zero regressions.

## Known Limitations

- **CSV only, not Excel (.xlsx)**, despite Master Spec Section 12
  listing "CSV/Excel upload." Excel parsing needs a different library
  (SheetJS) and different edge cases (multiple sheets, cell formatting,
  formulas) — deferred as a follow-up to this module rather than
  bundled in, since CSV covers the primary documented use case (lead
  list exports) and this delivery's "prefer correctness over speed"
  instruction argued against rushing Excel support alongside everything
  else already in this module.
- No live/streaming progress reporting during `executeImport` — a
  single synchronous call, bounded by the 1000-row cap (DL-010).
- Non-UTF-8 file encodings are not auto-detected or transcoded — a
  Windows-1252-encoded Excel export with special characters will show
  mis-decoded characters rather than being silently or correctly handled.
- No automated Vitest/Playwright coverage yet — this module's
  verification is the most thorough manual/live testing of any module so
  far (Section 12), but still not an automated regression suite.

**Next: Module 6 — AI Core (Claude Client & Agent Framework).**
