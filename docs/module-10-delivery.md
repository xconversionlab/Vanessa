# Module 10 — Relationship Intelligence & Memory Engine

Delivered under Master Specification v1.2.0, on top of the frozen
architecture. Order follows this delivery's own instruction structure.

## 0. Pre-Implementation Reviews — DL-021

Full six-review assessment recorded before any code was written. Key
finding: most of "the long-term memory of Vanessa" already existed —
`interactions` is already an append-only event log with pain points,
buying signals, objections, and full-text search; `relationship_score_history`
(Module 7) already preserves score history. Two genuine gaps required
new, additive schema:

1. **Promises had no individual identity or status** — just text
   arrays on each interaction, no way to track "outstanding" vs.
   "fulfilled."
2. **Company/contact fact changes were silently overwritten** —
   directly contradicting this module's central "never overwrite
   history" mandate for exactly the facts it names (fleet, hiring,
   decision makers).

Both required a small, additive touch to Module 7's already-shipped
`approveCompanyUpdates`/`approveContactUpdates` — recording history
immediately before the existing update, without changing which fields
are approved or how. Full reasoning in DL-021.

## 1. Database — Two New Tables

Migration `00021_memory_engine.sql`: `promises` (individual promise/
commitment tracking with status) and `fact_change_log` (append-only,
old/new value capture). Both RLS-enabled and forced, both indexed for
the query patterns this module needs. Applied and verified in a full
21-migration clean-room run.

## 2. Memory Engine

- **Promise extraction**: additive to Universal Processing Stage 5 —
  right where `ai_promises_made`/`ai_promises_received` are already
  written to the interaction row, now also creates individual
  `promises` rows with `status = 'outstanding'`. No change to AI logic.
- **Fact change logging**: additive to `approveCompanyUpdates`/
  `approveContactUpdates` — fetches current values immediately before
  the existing `UPDATE`, writes `fact_change_log` rows for whatever
  actually changed. Live-verified with a real before/after sequence.
- **Never overwrite, always append**: enforced structurally — no
  Server Action in this module issues an `UPDATE`/`DELETE` against
  `fact_change_log`; `promises` allows only an explicit status
  transition, never a rewrite of the promise text or origin.

## 3. Features Delivered

Relationship Dashboard (score/trend/communication frequency/days since
last contact/outstanding promises/follow-ups/buying signals/objections/
decision makers/AI explanation), unified Relationship Timeline
(interactions + fact changes + score changes + emails + coaching, one
merged chronological list), Promise/Commitment Tracking, Decision Maker
History (a filtered view of `fact_change_log`), Relationship Search
(full-text, reusing Module 2's existing `interactions.fts` index — no
new search infrastructure), and five Deterministic Insights (frequently
delayed follow-ups, most common objections, fastest responding
companies, longest inactive relationships, most engaged companies) —
all pure statistical aggregation, zero AI calls, per DL-021.

## 4. A Real Pre-Existing Gap Found and Closed

`CompanyTimeline` and `ContactTimeline` (Modules 3/4) had been
permanent "No conversations yet" placeholders since they were written —
each one's own comment said "Module 7 populates this table," but
nothing ever went back to wire them once Module 7 shipped. Both company
and contact profile pages were silently showing a stale empty state for
real, accumulated history. Fixed by wiring both pages to this module's
real timeline (`getRelationshipTimeline`/new `getContactTimeline`,
refactored to share one `buildTimeline()` implementation rather than
duplicate the merge logic) — both now-orphaned stub components removed
after confirming zero remaining importers. Full account in DL-022.

## 5. Security

RLS live-verified on both new tables — cross-tenant reads return zero
rows, and a direct write-spoofing attempt (`INSERT` under another
user's `user_id`) is rejected at the database level. AI internals never
exposed; the UI reads only already-validated columns.

## 6. Performance

All new read paths reuse existing indexes
(`idx_interactions_occurred`, `idx_interactions_fts`,
`idx_relationship_history_company/contact`) plus the two new tables'
own indexes. Insights computed via query + application-code
aggregation, matching the established Modules 8/9 precedent.

## 7. Quality Gates

```
$ npx tsc --noEmit          → clean
$ npm run lint               → clean (0 errors, 0 warnings)
$ npm run build               → clean, 26 routes (3 new), zero regressions
   /relationships              165 B
   /relationships/[companyId] 1.80 kB
   /relationships/search      1.87 kB
$ (full 21-migration clean-room run)  → 21/21 clean
$ npm run types:check-drift  → PASS, zero drift
$ (RLS cross-tenant + write-spoofing tests) → both correctly rejected
$ (fact-change-log live before/after test)  → old values preserved,
                                                live values correct
$ (promise tracking live test)              → status transitions correct
$ (full-text search live test)              → correct matches, correct
                                                exclusions
$ (deterministic insights test)             → correct against realistic
                                                multi-company data
```

## Known Limitations

- **Module numbering collision, flagged not hidden**: the Master
  Spec's original roadmap already had a "Module 10" (Research +
  Pre-Call Brief, unbuilt). This delivery's instructions labeled a
  different feature set "Module 10" — delivered as such, since that's
  what actually governs delivery order at this point. The original
  Module 10 remains unbuilt and should be renumbered whenever
  prioritized. Full note in `docs/Architecture.md`'s dependency graph.

- No automated Vitest coverage yet for `insights.ts` — verified via
  live manual/realistic-data testing instead, consistent with every
  module's practice so far.
- "Decision Maker History" is a filtered view of `fact_change_log`
  (`field_name IN ('role', 'title')`), not a dedicated concept — the
  underlying data (a contact's role changing) is captured correctly,
  but there's no explicit `is_decision_maker` flag distinguishing
  "owner" from other roles beyond the existing `role` enum.
- Response-time insight ("fastest responding companies") only counts
  outbound→inbound interaction pairs recorded as separate `interactions`
  rows — email opens/clicks (which don't create a new interaction row)
  aren't part of this specific calculation.
- No dedicated multi-org load test at Module 7's 100/500/1000-row
  scale for this module specifically.

**Next: awaiting direction on Module 11 or other priority.**
