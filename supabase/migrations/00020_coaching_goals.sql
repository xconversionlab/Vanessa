-- Module 9 — Migration 00020
-- The only new schema Module 9 needs (DL-019's Database Impact Review):
-- user-set improvement goals. Everything else (trends, patterns,
-- strength/weakness analysis) is computed at read time from the
-- existing coaching_scores/coaching_summaries/interactions tables —
-- no new persisted derived-data tables, avoiding a second source of
-- truth that could drift from the AI-written originals.

CREATE TABLE coaching_goals (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  org_id          uuid NULL,

  -- NULL dimension = an overall-score goal, not a per-dimension one.
  -- Uses the REAL coaching_dimension enum (DL-019: 9 values, not the
  -- 12 the Module 9 instruction listed) — never invents a dimension
  -- that isn't actually scored by the coaching agent.
  dimension       coaching_dimension NULL,
  target_score    smallint NOT NULL CHECK (target_score BETWEEN 1 AND 10),
  target_date     date NULL,
  status          text NOT NULL DEFAULT 'active',
  note            text NULL,

  achieved_at     timestamptz NULL,
  achieved_score  smallint NULL CHECK (achieved_score BETWEEN 1 AND 10),

  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT chk_coaching_goals_status CHECK (
    status IN ('active', 'achieved', 'abandoned')
  )
);

CREATE INDEX idx_coaching_goals_user ON coaching_goals(user_id, status);
CREATE INDEX idx_coaching_goals_dimension ON coaching_goals(user_id, dimension)
  WHERE dimension IS NOT NULL;

CREATE TRIGGER trg_coaching_goals_updated_at
  BEFORE UPDATE ON coaching_goals
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

ALTER TABLE coaching_goals ENABLE ROW LEVEL SECURITY;
ALTER TABLE coaching_goals FORCE ROW LEVEL SECURITY;

CREATE POLICY "Users see own coaching_goals"
  ON coaching_goals FOR ALL
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
