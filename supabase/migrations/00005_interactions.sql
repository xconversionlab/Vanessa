-- Module 2 — Migration 00005
-- interactions table (Master Spec Section 3.2) — the relationship timeline.

CREATE TABLE interactions (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  org_id          uuid NULL,

  company_id      uuid NULL REFERENCES companies(id) ON DELETE SET NULL,
  contact_id      uuid NULL REFERENCES contacts(id) ON DELETE SET NULL,

  channel         channel NOT NULL,
  direction       text NOT NULL DEFAULT 'outbound',
  occurred_at     timestamptz NOT NULL DEFAULT now(),
  duration_seconds integer NULL,
  outcome         interaction_outcome NULL,

  quo_transcript  text NULL,
  quo_summary     text NULL,

  ai_crm_notes        text NULL,
  ai_pain_points       jsonb NULL DEFAULT '[]'::jsonb,
  ai_buying_signals    jsonb NULL DEFAULT '[]'::jsonb,
  ai_objections        jsonb NULL DEFAULT '[]'::jsonb,
  ai_promises_made     jsonb NULL DEFAULT '[]'::jsonb,
  ai_promises_received jsonb NULL DEFAULT '[]'::jsonb,
  ai_key_quotes        jsonb NULL DEFAULT '[]'::jsonb,
  ai_sentiment         text NULL,
  ai_interest_level    smallint NULL CHECK (ai_interest_level BETWEEN 0 AND 100),
  ai_summary           text NULL,
  ai_company_updates   jsonb NULL DEFAULT '{}'::jsonb,
  ai_contact_updates   jsonb NULL DEFAULT '{}'::jsonb,

  source          data_source NOT NULL DEFAULT 'manual',
  tags            text[] NULL DEFAULT '{}',
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT chk_interactions_direction CHECK (direction IN ('inbound', 'outbound'))
);

CREATE INDEX idx_interactions_user_id ON interactions(user_id);
CREATE INDEX idx_interactions_company ON interactions(company_id);
CREATE INDEX idx_interactions_contact ON interactions(contact_id);
CREATE INDEX idx_interactions_occurred ON interactions(user_id, occurred_at DESC);
CREATE INDEX idx_interactions_channel ON interactions(user_id, channel);
CREATE INDEX idx_interactions_outcome ON interactions(user_id, outcome);

ALTER TABLE interactions ADD COLUMN fts tsvector
  GENERATED ALWAYS AS (
    setweight(to_tsvector('english', coalesce(ai_crm_notes, '')), 'A') ||
    setweight(to_tsvector('english', coalesce(ai_summary, '')), 'B') ||
    setweight(to_tsvector('english', coalesce(quo_summary, '')), 'C') ||
    setweight(to_tsvector('english', coalesce(quo_transcript, '')), 'D')
  ) STORED;
CREATE INDEX idx_interactions_fts ON interactions USING gin(fts);

CREATE TRIGGER trg_interactions_updated_at
  BEFORE UPDATE ON interactions
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();
