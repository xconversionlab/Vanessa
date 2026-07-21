-- Module 2 — Migration 00012
-- embeddings schema (Master Spec Section 3.2). Kept in its own schema so
-- application tables and vector-search tables have a clean boundary
-- (Section 2, architecture principle: workflow tables vs. AI infrastructure).

CREATE SCHEMA IF NOT EXISTS embeddings;

CREATE TABLE embeddings.interactions (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  interaction_id  uuid NOT NULL REFERENCES public.interactions(id) ON DELETE CASCADE,
  user_id         uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  content         text NOT NULL,
  embedding       vector(1536) NOT NULL,
  created_at      timestamptz NOT NULL DEFAULT now(),
  UNIQUE(interaction_id)
);

CREATE INDEX idx_emb_interactions_user ON embeddings.interactions(user_id);
CREATE INDEX idx_emb_interactions_vec ON embeddings.interactions
  USING ivfflat (embedding vector_cosine_ops) WITH (lists = 100);

CREATE TABLE embeddings.companies (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id      uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  user_id         uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  content         text NOT NULL,
  embedding       vector(1536) NOT NULL,
  created_at      timestamptz NOT NULL DEFAULT now(),
  UNIQUE(company_id)
);

CREATE INDEX idx_emb_companies_user ON embeddings.companies(user_id);
CREATE INDEX idx_emb_companies_vec ON embeddings.companies
  USING ivfflat (embedding vector_cosine_ops) WITH (lists = 100);
