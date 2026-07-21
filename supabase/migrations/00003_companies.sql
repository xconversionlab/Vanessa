-- Module 2 — Migration 00003
-- companies table (Master Spec Section 3.2) + shared updated_at trigger
-- function used by every subsequent table that needs one.

CREATE OR REPLACE FUNCTION update_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TABLE companies (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  org_id          uuid NULL, -- Phase 3

  -- FACTS (verified / manual)
  name            text NOT NULL,
  legal_name      text NULL,
  company_type    company_type NOT NULL DEFAULT 'other',
  dot_number      text NULL,
  mc_number       text NULL,
  fleet_size      integer NULL,
  phone           text NULL,
  email           text NULL,
  website         text NULL,
  address_line1   text NULL,
  address_line2   text NULL,
  city            text NULL,
  state           text NULL,
  zip             text NULL,
  country         text NOT NULL DEFAULT 'US',
  region          text NULL,

  -- FACTS (operational)
  owner_name          text NULL,
  years_in_business   integer NULL,
  number_of_stations  integer NULL,
  service_area        text NULL,

  -- FACTS (recruitment status)
  has_internal_recruiter  boolean NULL,
  currently_hiring        boolean NULL,
  outsources_recruiting   boolean NULL,
  recruitment_vendor      text NULL,

  -- STAGE
  lead_stage      lead_stage NOT NULL DEFAULT 'raw',
  stage_changed_at timestamptz NULL,

  -- AI INFERENCE
  ai_opportunity_score    smallint NULL CHECK (ai_opportunity_score BETWEEN 0 AND 100),
  ai_relationship_score   smallint NULL CHECK (ai_relationship_score BETWEEN 0 AND 100),
  ai_recruitment_score    smallint NULL CHECK (ai_recruitment_score BETWEEN 0 AND 100),
  ai_buying_probability   smallint NULL CHECK (ai_buying_probability BETWEEN 0 AND 100),
  ai_sentiment            text NULL,
  ai_summary              text NULL,
  ai_next_action          text NULL,
  ai_suggested_opener     text NULL,
  ai_likely_objections    jsonb NULL DEFAULT '[]'::jsonb,
  ai_research_data        jsonb NULL DEFAULT '{}'::jsonb,
  ai_last_researched_at   timestamptz NULL,
  ai_confidence           smallint NULL CHECK (ai_confidence BETWEEN 0 AND 100),

  -- META
  source          data_source NOT NULL DEFAULT 'manual',
  tags            text[] NULL DEFAULT '{}',
  is_active       boolean NOT NULL DEFAULT true,
  notes           text NULL,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_companies_user_id ON companies(user_id);
CREATE INDEX idx_companies_lead_stage ON companies(user_id, lead_stage);
CREATE INDEX idx_companies_company_type ON companies(user_id, company_type);
CREATE INDEX idx_companies_state ON companies(user_id, state);
CREATE INDEX idx_companies_tags ON companies USING gin(tags);
CREATE INDEX idx_companies_dot ON companies(dot_number) WHERE dot_number IS NOT NULL;
CREATE INDEX idx_companies_name_trgm ON companies USING gin(name gin_trgm_ops);

ALTER TABLE companies ADD COLUMN fts tsvector
  GENERATED ALWAYS AS (
    setweight(to_tsvector('english', coalesce(name, '')), 'A') ||
    setweight(to_tsvector('english', coalesce(owner_name, '')), 'B') ||
    setweight(to_tsvector('english', coalesce(city, '')), 'C') ||
    setweight(to_tsvector('english', coalesce(state, '')), 'C') ||
    setweight(to_tsvector('english', coalesce(notes, '')), 'D') ||
    setweight(to_tsvector('english', coalesce(ai_summary, '')), 'D')
  ) STORED;
CREATE INDEX idx_companies_fts ON companies USING gin(fts);

CREATE TRIGGER trg_companies_updated_at
  BEFORE UPDATE ON companies
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();
