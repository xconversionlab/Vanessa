-- Module 2 — Migration 00009
-- patterns table (Master Spec Section 3.2) — Pattern Intelligence Agent
-- output store, first used in Phase 2 but the table ships now so Phase 1's
-- schema is complete and stable (Section 17.8: additive, no later
-- retrofitting of a Phase-2-only table into an already-shipped schema).

CREATE TABLE patterns (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,

  pattern_type    text NOT NULL,
  pattern_text    text NOT NULL,
  context         text NULL,
  success_count   integer NOT NULL DEFAULT 1,
  company_types   company_type[] NULL DEFAULT '{}',
  regions         text[] NULL DEFAULT '{}',
  roles           text[] NULL DEFAULT '{}',

  source_interactions uuid[] NULL DEFAULT '{}',
  ai_effectiveness_score smallint NULL CHECK (ai_effectiveness_score BETWEEN 0 AND 100),

  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now(),

  -- Section 6.2 Agent 7 documents exactly these pattern types.
  CONSTRAINT chk_patterns_type CHECK (
    pattern_type IN ('opening', 'question', 'rebuttal', 'closing', 'rapport', 'discovery')
  )
);

CREATE INDEX idx_patterns_user ON patterns(user_id, pattern_type);

CREATE TRIGGER trg_patterns_updated_at
  BEFORE UPDATE ON patterns
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();
