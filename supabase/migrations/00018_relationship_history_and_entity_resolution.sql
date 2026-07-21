-- Migration 00018 — Master Spec Section 18.5 ("never destroy historical
-- relationship data") + Section 18.1's entity-resolution audit needs.
-- Additive on top of Module 7's already-shipped schema (00001-00017).

-- Every relationship score recalculation (Universal Processing Contract
-- Stage 3b / Section 18.5) writes a row here BEFORE updating the live
-- companies.ai_relationship_score / contacts.ai_relationship_score
-- column — so the score's history is preserved, not overwritten in place.
CREATE TABLE relationship_score_history (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,

  company_id      uuid NULL REFERENCES companies(id) ON DELETE CASCADE,
  contact_id      uuid NULL REFERENCES contacts(id) ON DELETE CASCADE,
  interaction_id  uuid NULL REFERENCES interactions(id) ON DELETE SET NULL,

  score           smallint NOT NULL CHECK (score BETWEEN 0 AND 100),
  previous_score  smallint NULL CHECK (previous_score BETWEEN 0 AND 100),

  -- Section 18.5's additional tracked dimensions, alongside the score.
  communication_frequency real NULL, -- interactions per 30 days
  trust_level     smallint NULL CHECK (trust_level BETWEEN 0 AND 100),
  responsiveness  smallint NULL CHECK (responsiveness BETWEEN 0 AND 100),
  buying_intent   smallint NULL CHECK (buying_intent BETWEEN 0 AND 100),
  decision_maker_confidence smallint NULL CHECK (decision_maker_confidence BETWEEN 0 AND 100),
  next_best_action text NULL,

  created_at      timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT chk_relationship_history_target CHECK (
    company_id IS NOT NULL OR contact_id IS NOT NULL
  )
);

CREATE INDEX idx_relationship_history_company ON relationship_score_history(company_id, created_at DESC)
  WHERE company_id IS NOT NULL;
CREATE INDEX idx_relationship_history_contact ON relationship_score_history(contact_id, created_at DESC)
  WHERE contact_id IS NOT NULL;
CREATE INDEX idx_relationship_history_user ON relationship_score_history(user_id);

ALTER TABLE relationship_score_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE relationship_score_history FORCE ROW LEVEL SECURITY;

CREATE POLICY "Users see own relationship_score_history"
  ON relationship_score_history FOR ALL
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- Entity Resolution audit trail (Master Spec Section 18.1/18.2). Every
-- time the Universal Processor attempts to resolve a company/contact
-- from ingested content, this records what it tried, what it found,
-- and what confidence it assigned — both for debugging match quality
-- over time and so "why did Vanessa pick this company" is always
-- answerable, not a black box.
CREATE TABLE entity_resolution_log (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,

  entity_type     text NOT NULL, -- 'company' | 'contact'
  match_signal    text NOT NULL, -- 'phone' | 'dot_number' | 'name_exact' | 'name_fuzzy' | 'email_domain' | 'ai_fuzzy' | 'none'
  confidence      smallint NOT NULL CHECK (confidence BETWEEN 0 AND 100),
  auto_selected   boolean NOT NULL DEFAULT false,
  candidate_count smallint NOT NULL DEFAULT 0,

  resolved_company_id uuid NULL REFERENCES companies(id) ON DELETE SET NULL,
  resolved_contact_id  uuid NULL REFERENCES contacts(id) ON DELETE SET NULL,
  interaction_id  uuid NULL REFERENCES interactions(id) ON DELETE SET NULL,

  created_at      timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT chk_entity_resolution_type CHECK (entity_type IN ('company', 'contact')),
  CONSTRAINT chk_entity_resolution_signal CHECK (
    match_signal IN ('phone', 'dot_number', 'name_exact', 'name_fuzzy', 'email_domain', 'ai_fuzzy', 'none')
  )
);

CREATE INDEX idx_entity_resolution_user ON entity_resolution_log(user_id, created_at DESC);

ALTER TABLE entity_resolution_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE entity_resolution_log FORCE ROW LEVEL SECURITY;

CREATE POLICY "Users see own entity_resolution_log"
  ON entity_resolution_log FOR ALL
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- Fuzzy company-name matching for entity resolution (Master Spec
-- Section 18.1, signal 3). Uses the real pg_trgm similarity() function
-- against idx_companies_name_trgm (Module 2) rather than fetching every
-- company into application memory and approximating similarity in JS —
-- correct AND faster, since it uses the existing trigram index.
CREATE OR REPLACE FUNCTION match_companies_by_name(
  query_name text,
  match_user_id uuid,
  similarity_threshold float DEFAULT 0.6,
  match_count int DEFAULT 10
)
RETURNS TABLE (
  id uuid,
  name text,
  similarity float
)
LANGUAGE sql STABLE
AS $$
  SELECT c.id, c.name, similarity(c.name, query_name) AS similarity
  FROM companies c
  WHERE c.user_id = match_user_id
    AND c.is_active = true
    AND similarity(c.name, query_name) >= similarity_threshold
  ORDER BY similarity DESC
  LIMIT match_count;
$$;

-- Same for contacts, matching on first_name || ' ' || last_name
-- (Master Spec Section 18.2).
CREATE OR REPLACE FUNCTION match_contacts_by_name(
  query_name text,
  match_user_id uuid,
  similarity_threshold float DEFAULT 0.6,
  match_count int DEFAULT 10
)
RETURNS TABLE (
  id uuid,
  full_name text,
  similarity float
)
LANGUAGE sql STABLE
AS $$
  SELECT
    ct.id,
    trim(coalesce(ct.first_name, '') || ' ' || coalesce(ct.last_name, '')) AS full_name,
    similarity(trim(coalesce(ct.first_name, '') || ' ' || coalesce(ct.last_name, '')), query_name) AS similarity
  FROM contacts ct
  WHERE ct.user_id = match_user_id
    AND ct.is_active = true
    AND similarity(trim(coalesce(ct.first_name, '') || ' ' || coalesce(ct.last_name, '')), query_name) >= similarity_threshold
  ORDER BY similarity DESC
  LIMIT match_count;
$$;
