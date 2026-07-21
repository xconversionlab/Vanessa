# Module 9 — AI Sales Coach

Delivered under Master Specification v1.2.0, on top of the frozen
v0.8.0 architecture. Order follows this delivery's own instruction
structure (6 pre-implementation reviews → features → quality gates →
documentation → self-review).

## 0. Pre-Implementation Reviews — DL-019

Full six-review assessment recorded before any code was written. The
most consequential finding: **the instruction's 12-dimension scorecard
list does not match the already-shipped, frozen `coaching@1.0.0` agent**,
which scores exactly 9 dimensions (energy, confidence, listening,
discovery, rapport, empathy, questions, closing, professionalism) — not
the 12 requested. Since this delivery explicitly forbids modifying the
AI Core or the Universal Processing pipeline, Module 9 was built
entirely against the real, already-scored 9 dimensions. Full reasoning
and a recommended (not implemented) `coaching@2.0.0` follow-up are in
DL-019.

Second finding: pattern detection is implemented as deterministic
statistical analysis over `coaching_scores` history, not a new AI call
— avoids both duplicating AI logic and conflating responsibility with
the unrelated, still-unbuilt `pattern-intelligence@1.0.0` placeholder
reserved for a different future module.

## 1. Functional Specification

Transform Vanessa from a call-automation tool into a personal sales
improvement platform: a dashboard, searchable/filterable history, full
call scorecards, personal-improvement analysis (what improved/regressed/
stayed consistent since the last call), evidence-based pattern
detection, weekly/monthly progress tracking, and goal setting — all
built entirely on top of Module 7's already-generated coaching data,
with one new table (`coaching_goals`) for user-set targets.

## 2. Database — Minimum Necessary Schema

Migration `00020_coaching_goals.sql`: one new table. Everything else
(trends, patterns, strength/weakness analysis, weekly/monthly progress)
is computed at read time from `coaching_scores`/`coaching_summaries`/
`interactions` — no new persisted derived-data tables, avoiding a
second source of truth that could drift from the AI-written originals.
Applied and verified in a full 20-migration clean-room run.

## 3. AI Core Reuse

Zero new AI calls. `coaching_scores`/`coaching_summaries` are read-only
in this module — written exclusively by Module 7's Stage 3c, which this
module never touches. `executeAgent()` is not called anywhere in
`src/actions/coaching.ts` or `src/lib/coaching/`.

## 4. Deterministic Analysis Layer

`src/lib/coaching/trends.ts` and `src/lib/coaching/patterns.ts` — pure
functions, no I/O, no AI call:
- `computePersonalImprovement` — per-dimension delta between the
  current call and the previous one for the same company, deriving
  best/worst habit, highest-impact improvement, next objective, and a
  concrete action to try.
- `buildTrendPoints` / `computeTrendDirection` — overall score trend
  from a report list.
- `computePeriodProgress` — weekly/monthly averages via calendar-bucket
  grouping (ISO week keys for weekly, year-month keys for monthly).
- `detectPatterns` — threshold/frequency analysis over a rolling
  10-call window; never returns a pattern below `MIN_SAMPLE_SIZE`
  (3) calls of evidence, and every returned pattern carries its exact
  `evidenceCount`/`sampleSize` so a reader can verify the claim, not
  just trust a label.

All four were live-tested against a deliberately-designed 6-call
synthetic history (a built-in recurring "questions" weakness, an
improving overall trend) before being wired into any Server Action —
confirmed the detector found exactly the designed-in pattern and
nothing invented, and confirmed the insufficient-data edge case
correctly reports zero patterns rather than a guess.

## 5. Server Actions

`src/actions/coaching.ts`: `getCoachingDashboard`, `getCoachingHistory`
(paginated, searchable, filterable), `getCoachingDetail` (scorecard +
personal improvement vs. the previous call), `getCoachingProgress`
(weekly/monthly), and full `coaching_goals` CRUD. See `docs/API.md`'s
Module 9 section for the full contract.

**A real bug was found and fixed during implementation, not left in**:
the first draft used embedded Supabase selects for the
interactions/companies/contacts join, which — per DL-014's already-
documented limitation — resolve to a `SelectQueryError` at the type
level because `database.ts`'s hand-generated types have no
`Relationships` metadata. Confirmed with a throwaway probe file, then
rewritten across all three affected query sites (report fetching,
history filtering, previous-call lookup) to use separate typed queries.
Full account in DL-020.

## 6. Components

`RadarChart`, `TrendChart` — hand-built SVG, zero charting library
dependency, per this delivery's explicit "avoid heavy visualization
libraries" instruction. `Scorecard` (every score ships with its AI
explanation — "never display only numbers" enforced structurally, not
just by convention). `PersonalImprovement`, `PatternList` (every
pattern shows its evidence count/sample size). `GoalTracker` (the one
Client Component with real interactivity beyond filters). `CoachingHistory`
(search + dimension/score filters + pagination).

## 7. Pages

`/coaching` (dashboard — stats, trend chart, patterns, goals, recent
calls), `/coaching/history` (full searchable/filterable/paginated
list), `/coaching/[interactionId]` (full scorecard + personal
improvement). All three are Server Components at the page level; only
the interactive filter controls and goal form are Client Components,
per the "Server Components by default" requirement.

## 8. Security

Every Server Action re-derives session from cookies and scopes every
query by `user_id`; RLS is the enforcement boundary, live-verified —
not assumed. AI internals (prompts, raw model output, `ai_requests`
audit rows) are never exposed; the UI reads only already-validated
`coaching_scores`/`coaching_summaries` columns.

**Live-verified, not assumed**: a second user querying any coaching
table sees exactly zero rows (clean empty result, not an error) — the
dashboard's empty state is exercised by this exact scenario. A direct
attempt to `INSERT` a `coaching_goals` row under a spoofed `user_id`
was rejected by RLS at the database level with `new row violates row-
level security policy`.

## 9. Performance

Live-tested at 50 coached calls / 450 individual dimension scores:
pagination, dimension+score filtering, and full-history aggregation
(the data source for every trend/pattern computation) all completed in
single-digit milliseconds using only Module 2's existing indexes — no
new indexes needed, confirming rather than just asserting the DL-019
Performance Review's assumption.

## 10. Quality Gates

```
$ npx tsc --noEmit          → clean
$ npm run lint               → clean (0 errors, 0 warnings)
$ npm run build               → clean, 22 routes (3 new), zero regressions
   /coaching                3.01 kB
   /coaching/history        2.29 kB
   /coaching/[interactionId]  162 B
$ (full 20-migration clean-room run)  → 20/20 clean
$ npm run types:check-drift  → PASS, zero drift
$ (RLS cross-tenant test)    → zero rows visible to a second user, across
                                coaching_scores/summaries/goals
$ (RLS write-spoofing test)  → INSERT under a spoofed user_id rejected
$ (50-call scale test)       → all queries <5ms
$ (deterministic-logic test) → pattern/trend functions verified against
                                a designed synthetic 6-call history
```

## Known Limitations

- **The scorecard's 9 dimensions don't match this delivery's own
  12-dimension instruction list** — recorded in full in DL-019/DL-020,
  not silently resolved. A `coaching@2.0.0` prompt version adding the
  four missing dimensions is the recommended follow-up, requiring its
  own explicit approval as a breaking change to frozen AI
  infrastructure.
- No automated Vitest coverage yet for `trends.ts`/`patterns.ts` —
  verified via live manual testing against realistic and synthetic
  data instead, consistent with every module's practice so far, but
  these pure functions are strong first candidates for the automated
  suite the CTO audit (DL-018) recommended.
- Weekly/monthly progress buckets by calendar week/month, not a rolling
  window — a goal set mid-week won't show partial progress until the
  bucket completes. Acceptable for Phase 1; worth revisiting if weekly
  coaching check-ins become a core workflow.
- Mobile bottom nav does not include a Coaching entry (the existing
  5-item mobile constraint, documented since the last audit, is
  already at capacity with Dashboard/Process/Companies/Contacts/
  Emails) — Coaching remains reachable via the desktop sidebar and
  in-context links. Not a regression; a scope-respecting trade-off.

**Next: awaiting direction on Module 10 or other priority.**
