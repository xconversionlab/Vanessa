-- Module 2 — Migration 00010
-- daily_briefs table (Master Spec Section 3.2).

CREATE TABLE daily_briefs (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,

  brief_date      date NOT NULL,
  priorities      jsonb NOT NULL DEFAULT '[]'::jsonb,
  follow_ups_due  jsonb NOT NULL DEFAULT '[]'::jsonb,
  hot_leads       jsonb NOT NULL DEFAULT '[]'::jsonb,
  companies_changing jsonb NOT NULL DEFAULT '[]'::jsonb,
  recommendations jsonb NOT NULL DEFAULT '[]'::jsonb,
  stats           jsonb NOT NULL DEFAULT '{}'::jsonb,
  full_brief      text NOT NULL,

  created_at      timestamptz NOT NULL DEFAULT now(),
  UNIQUE(user_id, brief_date)
);

CREATE INDEX idx_daily_briefs_user_date ON daily_briefs(user_id, brief_date DESC);
