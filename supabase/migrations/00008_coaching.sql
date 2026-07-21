-- Module 2 — Migration 00008
-- coaching_scores + coaching_summaries (Master Spec Section 3.2).

CREATE TABLE coaching_scores (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  interaction_id  uuid NOT NULL REFERENCES interactions(id) ON DELETE CASCADE,

  dimension       coaching_dimension NOT NULL,
  score           smallint NOT NULL CHECK (score BETWEEN 1 AND 10),
  explanation     text NOT NULL,
  suggestion      text NULL,

  created_at      timestamptz NOT NULL DEFAULT now(),
  UNIQUE(interaction_id, dimension)
);

CREATE INDEX idx_coaching_scores_user ON coaching_scores(user_id);
CREATE INDEX idx_coaching_scores_interaction ON coaching_scores(interaction_id);

CREATE TABLE coaching_summaries (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  interaction_id  uuid NOT NULL REFERENCES interactions(id) ON DELETE CASCADE,

  overall_score   smallint NOT NULL CHECK (overall_score BETWEEN 1 AND 10),
  strengths       jsonb NOT NULL DEFAULT '[]'::jsonb,
  improvements    jsonb NOT NULL DEFAULT '[]'::jsonb,
  specific_coaching text NOT NULL,
  best_moment     text NULL,
  missed_opportunity text NULL,

  created_at      timestamptz NOT NULL DEFAULT now(),
  UNIQUE(interaction_id)
);

CREATE INDEX idx_coaching_summaries_user ON coaching_summaries(user_id);
