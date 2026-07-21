-- Module 2 — Migration 00004
-- contacts + contact_companies (Master Spec Section 3.2).

CREATE TABLE contacts (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  org_id          uuid NULL,

  first_name      text NOT NULL,
  last_name       text NULL,
  title           text NULL,
  role            text NULL,
  phone           text NULL,
  email           text NULL,
  linkedin_url    text NULL,

  primary_company_id uuid NULL REFERENCES companies(id) ON DELETE SET NULL,

  timezone        text NULL,
  preferred_contact_method text NULL,
  best_time_to_call text NULL,
  notes           text NULL,

  ai_personality_type     text NULL,
  ai_communication_style  text NULL,
  ai_relationship_score   smallint NULL CHECK (ai_relationship_score BETWEEN 0 AND 100),
  ai_mood_last_contact    text NULL,
  ai_summary              text NULL,
  ai_recommended_approach text NULL,

  source          data_source NOT NULL DEFAULT 'manual',
  tags            text[] NULL DEFAULT '{}',
  is_active       boolean NOT NULL DEFAULT true,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_contacts_user_id ON contacts(user_id);
CREATE INDEX idx_contacts_company ON contacts(primary_company_id);
CREATE INDEX idx_contacts_name_trgm ON contacts USING gin(
  (coalesce(first_name, '') || ' ' || coalesce(last_name, '')) gin_trgm_ops
);
CREATE INDEX idx_contacts_tags ON contacts USING gin(tags);

ALTER TABLE contacts ADD COLUMN fts tsvector
  GENERATED ALWAYS AS (
    setweight(to_tsvector('english', coalesce(first_name, '') || ' ' || coalesce(last_name, '')), 'A') ||
    setweight(to_tsvector('english', coalesce(title, '')), 'B') ||
    setweight(to_tsvector('english', coalesce(notes, '')), 'C')
  ) STORED;
CREATE INDEX idx_contacts_fts ON contacts USING gin(fts);

CREATE TRIGGER trg_contacts_updated_at
  BEFORE UPDATE ON contacts
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

CREATE TABLE contact_companies (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  contact_id      uuid NOT NULL REFERENCES contacts(id) ON DELETE CASCADE,
  company_id      uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  role_at_company text NULL,
  is_current      boolean NOT NULL DEFAULT true,
  started_at      date NULL,
  ended_at        date NULL,
  created_at      timestamptz NOT NULL DEFAULT now(),
  UNIQUE(contact_id, company_id)
);

CREATE INDEX idx_contact_companies_contact ON contact_companies(contact_id);
CREATE INDEX idx_contact_companies_company ON contact_companies(company_id);
