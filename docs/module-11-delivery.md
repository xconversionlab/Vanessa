# Module 11 — Lead Intelligence & Pre-Call Brief

Delivered under Master Specification v1.2.0. This is the Master Spec's
originally-planned Module 10 ("Lead Research Agent & Pre-Call Brief"),
deferred while Relationship Intelligence & Memory Engine was delivered
first (as Module 10), now delivered under its actual-sequence number.
Full reconciliation in `vanessa-master-spec.md` Section 12 and
`docs/decision-log.md` DL-023.

## 0. Pre-Implementation Reviews — DL-024

Full six-review assessment recorded before any code was written. The
headline finding: **this module was already fully designed and mostly
schema-provisioned** — Module 6 registered both `lead-research@1.0.0`
and `pre-call-brief@1.0.0` with their exact I/O specified a full
delivery cycle ago; Module 2's original migration already has
`ai_research_data`, `ai_last_researched_at`, and five AI-owned scoring
columns sitting unused; and the `data_source`/`channel` enums already
have `'ai_research'`/`'note'` values, meaning proposed fact changes can
reuse `approveCompanyUpdates()` with **zero changes to Module 7** —
confirmed, not assumed (Section 4 below).

## 1. Database Impact

**Zero new migrations.** Confirmed live in a full 21-migration
clean-room run, unchanged from Module 10. This is the first module
since Module 6 to need no schema change at all — the database was
already fully provisioned for this module's needs.

## 2. AI Core Reuse

Both agents call `executeAgent()` with the already-registered prompt
IDs — no new prompt registry entries, no new AI infrastructure. Zero
duplicated AI logic.

**A real, non-obvious TypeScript issue found and fixed without
touching the AI Core**: `ExecuteAgentParams<T>`'s `outputSchema:
ZodType<T>` infers `.default()` fields as optional rather than
required-with-default. Confirmed with a throwaway probe file, not
assumed. Fixed by re-parsing `result.data` through the same schema
after the null check (the data already passed validation at runtime;
this only sharpens the type) — zero changes to `src/lib/ai/agent.ts`.
Full account in DL-025.

## 3. Lead Research

`researchCompany(companyId, forceRefresh?)`:
- AI-owned inference columns (`ai_opportunity_score`,
  `ai_recruitment_score`, `ai_suggested_opener`, `ai_likely_objections`,
  `ai_confidence`, `ai_summary`, `ai_research_data`) update directly —
  Section 3's Facts vs AI separation, same as `ai_relationship_score`
  already does.
- Proposed FACT changes (`fleet_size`, `owner_name`) never write
  directly — a lightweight `interactions` row (`channel = 'note'`,
  `source = 'ai_research'`) carries the proposal, and the completely
  unmodified `approveCompanyUpdates` (Module 7) applies it exactly as
  it already does for call-processing proposals. **Live-verified**: ran
  the real approval sequence end-to-end and confirmed it works, not
  assumed.
- **Caching, actually implemented, not just documented**: a real
  gap — the staleness constant was declared and explained in DL-024
  but never wired up, caught by the `no-unused-vars` lint rule the
  last audit added. Fixed: research fresher than 7 days returns the
  cached, re-validated result instead of a new AI call, with an
  explicit `forceRefresh` override.

## 4. Pre-Call Brief

`getPreCallBrief(companyId, contactId?)` — pure synthesis, proposes no
fact changes. Reuses Module 10's Relationship Memory
(`getRelationshipDashboard`) for outstanding promises/follow-ups/
relationship trend as a read dependency, not duplicated. Deliberately
not cached (DL-024) — always fresh, since a brief is most valuable
maximally current right before a call.

## 5. Deterministic Scoring

`src/lib/lead-intelligence/scoring.ts` — pure functions, no I/O, no AI
call. Lead Score (60/40 blend of opportunity fit and relationship
strength), Urgency (staleness + outstanding commitments), Priority
(combines both plus a fresh-signal boost). Every score returns its own
explanation string — "never display unexplained numbers" enforced
structurally. Live-tested against three realistic scenarios (hot lead,
cold unresearched company, warm-but-not-urgent relationship) — correct
relative ordering, no crashes on null inputs.

## 6. Search

DOT number and phone via existing exact-match indexes
(`idx_companies_dot`); keyword/location via the existing
`companies.fts` generated column (Module 2) — no new search
infrastructure. Priority filter applies post-fetch (a derived metric,
not a stored column), same trade-off pattern as Module 9's dimension
filter.

## 7. Components & Pages

`ScoreBadge`, `PreCallBriefCard` (explicit Facts / AI Interpretation /
Recommendations sections — this delivery's own requirement, enforced
visually, not just in prose), `PreCallBriefTrigger`, `ResearchTrigger`,
`LeadList`. Pages: `/leads` (dashboard, priority-ranked), `/leads/
[companyId]` (scores, research trigger, pre-call brief). Both linked
from the company profile page alongside the existing Relationship link.

## 8. Quality Gates

```
$ npx tsc --noEmit          → clean
$ npm run lint               → clean (0 errors, 0 warnings)
$ npm run build               → clean, 28 routes (2 new), zero regressions
   /leads                     167 B
   /leads/[companyId]       3.78 kB
$ (full 21-migration clean-room run)  → 21/21 clean, unchanged from Module 10
$ npm run types:check-drift  → PASS (no migration, so no drift possible —
                                 verified anyway, not assumed)
$ (RLS + search live tests)  → DOT/phone search correct, cross-tenant
                                 isolation confirmed
$ (approval-workflow reuse live test) → proven end-to-end, not assumed
$ (staleness-check live test)         → freshness calculation correct
$ (deterministic scoring test)        → correct across 3 realistic
                                          scenarios
```

## Known Limitations

- Pre-Call Brief is not cached — every request calls `executeAgent()`
  fresh, a deliberate simplicity choice given low request frequency
  (DL-024), revisitable if usage ever shows this as a real hot path.
- No automated Vitest coverage yet for `scoring.ts` — verified via live
  manual/realistic-scenario testing instead, consistent with every
  module's practice so far.
- Decision-maker enrichment (`decision_makers` in `LeadResearchResult`)
  is captured in `ai_research_data` but not yet surfaced as new
  `contacts` rows — a company researched with named decision makers
  doesn't automatically create contact records for them (would need its
  own approval-gated flow, out of this delivery's scope).

**Next: Module 12 — Universal Search (originally planned as Module 11;
renumbered per DL-023) or other priority.**
