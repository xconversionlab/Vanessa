# Module 12 — Universal Search & Command Center

Delivered under Master Specification v1.2.0. This is the originally-
planned Module 11 ("Universal Search"), renumbered to Module 12 per
DL-023's reconciliation, combined with a deterministic Command Center
dashboard — see DL-027 for the scope boundary against the original
Module 12 ("Dashboard & Sales Manager Agent," now Module 13), whose
remaining scope is narrowed to specifically the AI-generated daily
brief.

## 0. Pre-Implementation Reviews — DL-026, DL-027

Full six-review assessment recorded before any code was written. The
headline finding: `universal_search()` (Module 2, migration 00013) has
been dead, unused infrastructure since it was written — this module
activates it rather than building new search infrastructure. DL-027
separately clarified that this delivery's Command Center is
deliberately entirely deterministic, distinct from the still-unbuilt
AI-generated Sales Manager Agent brief.

## 1. Database Impact

Migration `00022_universal_search_command_center.sql`:
- Real `fts` + GIN index columns added to `promises`, `action_items`,
  `coaching_summaries` — the three explicitly named in this module's
  requirements with enough query volume to justify real indexing.
- `universal_search()` extended (`CREATE OR REPLACE FUNCTION`, not
  replaced) — the original three branches (companies/contacts/
  interactions) kept verbatim; five new branches added (promises,
  follow-ups, coaching, emails, fact changes).
- Two new tables: `saved_searches`, `search_history`.

Applied and verified in a full 22-migration clean-room run.

## 2. Universal Search — Live-Verified Across All 8 Types

Tested against realistic seeded data spanning every result type,
including a genuinely correct non-match (full-text AND semantics
correctly excluding a partial keyword overlap) and cross-tenant RLS
isolation verified even when explicitly passing another user's ID as
an RPC parameter — the same defense-in-depth Module 2 originally
proved for the RPC's first three branches now re-verified for all
eight.

**Never calls `executeAgent()`.** Search is pure Postgres full-text
search over already-AI-scored data — "search should remain useful even
when AI services are unavailable" is enforced structurally, not by
convention.

## 3. Command Palette

Global Cmd/Ctrl+K, mounted in the `(app)` layout so it's available on
every authenticated page. Quick actions filter instantly client-side;
real search queries debounce to the server. Hand-built (no dialog
library), consistent with this project's established "avoid heavy
dependencies unless clearly justified" discipline.

## 4. Search Page

Grouped results by type, saved searches, recent search history. The
header's search bar — correctly removed by the CTO audit (DL-018) for
linking to a page that didn't exist — is deliberately restored here,
now pointing at a real page.

## 5. Command Center Dashboard

Replaces the Module 1-era honest placeholder at `/dashboard`
(`getCommandCenterData()`, entirely deterministic): today's priorities,
upcoming follow-ups, outstanding promises, newest research, recent
coaching, relationship alerts, recently processed calls, recent
emails, quick-launch actions.

**A real, third-occurrence bug caught, not assumed safe**: the first
draft used an embedded Supabase select
(`action_items.select("..., companies(name)")`), which compiled clean
— the same `Array.isArray()` narrowing pattern that masked this exact
issue in Module 9 and Module 10. Did not trust the clean compile;
probed it directly (same technique as before), confirmed the masked
`SelectQueryError`, and fixed it with separate queries + a batch
name-resolution map. Full account, including a note that this is now
the third recurrence and the root cause (`database.ts`'s missing
Relationships metadata, open since Module 2) would be worth fixing at
the source eventually, in DL-028.

## 6. Quality Gates

```
$ npx tsc --noEmit          → clean
$ npm run lint               → clean (0 errors, 0 warnings)
$ npm run build               → clean, 29 routes (2 net new: /search;
                                 /dashboard replaced, not added),
                                 zero regressions
   /search                  3.25 kB
$ (full 22-migration clean-room run)  → 22/22 clean
$ npm run types:check-drift  → PASS, zero drift
$ (universal_search live test, all 8 types) → correct matches, correct
                                                non-matches, RLS confirmed
$ (Command Center live test, all 7 sections) → correct against real
                                                 seeded data
$ (saved_searches/search_history live test)  → CRUD correct, RLS
                                                 cross-tenant isolation
                                                 and write-spoofing
                                                 rejection both confirmed
```

## Known Limitations

- Email search matches subject only, not body (HTML body isn't clean
  to full-text index without stripping markup first) — a deliberate,
  proportionate trade-off (DL-026), not an oversight.
- `fact_change_log` and `emails` use `ILIKE`, not real `fts` — correct
  for their current query volume; would need a real index if either
  table's search usage grows significantly.
- No automated Vitest coverage yet for search ranking/grouping logic —
  verified via live manual/realistic-data testing instead.
- The Command Center is entirely deterministic — the AI-generated
  Sales Manager Agent daily brief (original Module 12, now Module 13's
  remaining scope per DL-027) is not part of this delivery.
- `database.ts`'s missing Relationships metadata (open since Module 2)
  has now caused the same masked-type-error bug pattern three times
  across three modules — flagged again, not yet fixed at the source
  (would require extending `scripts/generate-database-types.py` to
  introspect real foreign keys, a separate task from this module's
  scope).

**Next: Module 13 — Dashboard & Sales Manager Agent (the AI-generated
daily brief specifically — the dashboard shell itself is already
delivered as part of this module), or other priority.**
