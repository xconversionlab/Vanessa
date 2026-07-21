# VANESSA — Master Specification & Development Plan

**Version:** 1.0.0
**Status:** Approved for Implementation
**Author:** Chief Software Architect
**Date:** July 20, 2026

---

## 1. PRODUCT VISION

Vanessa is an AI Sales Intelligence & Relationship Manager purpose-built for a Sales Development Representative selling recruitment and operations support services to Amazon DSPs, Amazon Freight Partners, FedEx Linehaul Contractors, and FedEx Pickup & Delivery Contractors.

Vanessa is not a CRM. Vanessa is a sales memory — a second brain that remembers every company, every contact, every conversation, every promise, every objection, and every follow-up. It learns from every interaction and improves every day.

The call capture system is QUO. QUO provides recordings, transcripts, and summaries. Vanessa starts after the call. The user pastes QUO output into Vanessa, and Vanessa processes it into structured intelligence.

### 1.1 Core Value Propositions

1. **Eliminate manual research.** The Lead Research Agent auto-enriches every company with fleet data, DOT info, hiring signals, decision-maker identification, and opportunity scoring.
2. **Eliminate manual note-taking.** The Call Processing Agent extracts structured CRM notes, timeline events, action items, and follow-ups from pasted QUO transcripts.
3. **Eliminate manual email writing.** The Email Agent generates contextual follow-ups, LinkedIn messages, and proposals grounded in relationship history.
4. **Eliminate forgotten promises.** The Relationship Intelligence Agent tracks every commitment, objection, and timeline across all interactions.
5. **Eliminate cold-start calls.** The Pre-Call Brief Agent generates 10-second briefings with everything the user needs before dialing.
6. **Provide coaching.** The Sales Coach Agent scores calls and delivers specific, actionable feedback.
7. **Surface patterns.** The Pattern Intelligence Agent identifies what works across successful calls.
8. **Prioritize the day.** The Sales Manager Agent generates morning priorities, hot leads, and recommendations.

### 1.2 Design Philosophy

- **Workflow first, AI second.** The product follows the user's daily workflow: research → prepare → call → process → follow-up → repeat. AI enhances each step but never replaces the workflow.
- **Facts vs. AI.** Factual data (DOT numbers, fleet sizes, names, transcripts, dates) is stored separately from AI inference (relationship scores, buying probability, sentiment). The UI visually distinguishes the two.
- **One-person-first.** Phase 1 is built for a single user. Multi-tenancy is architected from day one but not exposed until Phase 3.
- **Browser-first.** Everything must work flawlessly on a Chromebook with Chrome. No desktop dependencies.
- **Paste-and-process.** The Universal Processor is the heart of the product. One large textbox. Paste transcript. Paste summary. Click process. Everything updates.

---

## 2. SYSTEM ARCHITECTURE

### 2.1 High-Level Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                     VANESSA FRONTEND                        │
│              Next.js 15 · React · TypeScript                │
│            TailwindCSS · shadcn/ui · Vercel                 │
├─────────────────────────────────────────────────────────────┤
│                     SUPABASE LAYER                          │
│  Auth │ Postgres │ pgvector │ Storage │ Edge Functions      │
│  Row-Level Security │ Realtime │ Cron (pg_cron)             │
├─────────────────────────────────────────────────────────────┤
│                     AI LAYER                                │
│  Claude API (primary) │ Grok API (secondary/research)       │
│  Structured Output │ Embeddings │ Agent Orchestration        │
├─────────────────────────────────────────────────────────────┤
│                     AUTOMATION LAYER                        │
│  n8n (Railway) │ Webhooks │ Scheduled Jobs │ Email (Resend) │
└─────────────────────────────────────────────────────────────┘
```

### 2.2 Request Flow

1. User interacts with Next.js frontend on Vercel.
2. Server Actions call Supabase directly (authenticated via Supabase Auth JWT).
3. AI-intensive operations call Claude/Grok APIs from Server Actions or Edge Functions.
4. AI responses are parsed into structured data and written to Postgres.
5. Embeddings are generated for semantic search and stored in pgvector.
6. n8n handles scheduled automations (morning briefs, change detection, email sends).
7. Resend handles transactional email delivery.

### 2.3 Authentication & Authorization

- Supabase Auth with email/password (Phase 1).
- Magic link login as alternative.
- All database tables protected by Row-Level Security (RLS) policies.
- Every table includes `user_id` column referencing `auth.users`.
- Phase 3 adds organization-scoped RLS, role-based access, and team permissions.

### 2.4 Multi-Tenancy Architecture (Built from Day One)

Every table includes:
- `user_id uuid references auth.users(id)` — the owning user.
- `org_id uuid null` — reserved for Phase 3 organization scoping.

RLS policies in Phase 1: `auth.uid() = user_id`.
RLS policies in Phase 3: `auth.uid() = user_id OR user_id IN (SELECT user_id FROM org_members WHERE org_id = companies.org_id)`.

### 2.5 API Key Management

AI API keys are stored as Supabase Vault secrets, never in client code or environment variables exposed to the browser. Server Actions and Edge Functions retrieve keys at runtime.

---

## 3. DATABASE SCHEMA

All tables live in the `public` schema. Embeddings live in a dedicated `embeddings` schema for clean separation. Enums are defined at the database level for type safety.

### 3.1 Enums

```sql
-- Company types the user sells into
CREATE TYPE company_type AS ENUM (
  'amazon_dsp',
  'amazon_freight',
  'fedex_linehaul',
  'fedex_pickup_delivery',
  'other'
);

-- Lifecycle stage of a lead
CREATE TYPE lead_stage AS ENUM (
  'raw',
  'researched',
  'contacted',
  'engaged',
  'qualified',
  'proposal_sent',
  'negotiating',
  'won',
  'lost',
  'churned',
  'inactive'
);

-- Communication channel
CREATE TYPE channel AS ENUM (
  'call',
  'email',
  'linkedin',
  'sms',
  'meeting',
  'proposal',
  'note'
);

-- Interaction outcome
CREATE TYPE interaction_outcome AS ENUM (
  'connected',
  'voicemail',
  'no_answer',
  'gatekeeper',
  'callback_scheduled',
  'meeting_scheduled',
  'interested',
  'not_interested',
  'wrong_number',
  'do_not_call',
  'already_outsourcing',
  'has_internal_recruiter',
  'other'
);

-- Data provenance: fact or AI inference
CREATE TYPE data_source AS ENUM (
  'manual',
  'import',
  'quo_transcript',
  'ai_research',
  'ai_inference',
  'n8n_automation',
  'api'
);

-- Action item status
CREATE TYPE action_status AS ENUM (
  'pending',
  'completed',
  'overdue',
  'cancelled'
);

-- Coaching dimension
CREATE TYPE coaching_dimension AS ENUM (
  'energy',
  'confidence',
  'listening',
  'discovery',
  'rapport',
  'empathy',
  'questions',
  'closing',
  'professionalism'
);
```

### 3.2 Core Tables

```sql
-- ============================================================
-- COMPANIES
-- ============================================================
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
  region          text NULL, -- e.g. "Southeast", "Texas"

  -- FACTS (operational)
  owner_name          text NULL,
  years_in_business   integer NULL,
  number_of_stations  integer NULL, -- for DSPs
  service_area        text NULL,

  -- FACTS (recruitment status)
  has_internal_recruiter  boolean NULL,
  currently_hiring        boolean NULL,
  outsources_recruiting   boolean NULL,
  recruitment_vendor      text NULL, -- who they outsource to

  -- STAGE
  lead_stage      lead_stage NOT NULL DEFAULT 'raw',
  stage_changed_at timestamptz NULL,

  -- AI INFERENCE (clearly separated)
  ai_opportunity_score    smallint NULL CHECK (ai_opportunity_score BETWEEN 0 AND 100),
  ai_relationship_score   smallint NULL CHECK (ai_relationship_score BETWEEN 0 AND 100),
  ai_recruitment_score    smallint NULL CHECK (ai_recruitment_score BETWEEN 0 AND 100),
  ai_buying_probability   smallint NULL CHECK (ai_buying_probability BETWEEN 0 AND 100),
  ai_sentiment            text NULL, -- 'positive', 'neutral', 'negative', 'unknown'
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

-- ============================================================
-- CONTACTS
-- ============================================================
CREATE TABLE contacts (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  org_id          uuid NULL,

  -- FACTS
  first_name      text NOT NULL,
  last_name       text NULL,
  title           text NULL, -- job title
  role            text NULL, -- 'owner', 'recruiter', 'operations_manager', 'hr', 'dispatcher', 'other'
  phone           text NULL,
  email           text NULL,
  linkedin_url    text NULL,

  -- CURRENT COMPANY LINK (many-to-many via junction, but primary here)
  primary_company_id uuid NULL REFERENCES companies(id) ON DELETE SET NULL,

  -- FACTS (personal context for rapport)
  timezone        text NULL,
  preferred_contact_method text NULL, -- 'call', 'email', 'linkedin', 'sms'
  best_time_to_call text NULL, -- e.g. "mornings", "after 2pm EST"
  notes           text NULL,

  -- AI INFERENCE
  ai_personality_type     text NULL,
  ai_communication_style  text NULL, -- 'direct', 'analytical', 'expressive', 'amiable'
  ai_relationship_score   smallint NULL CHECK (ai_relationship_score BETWEEN 0 AND 100),
  ai_mood_last_contact    text NULL,
  ai_summary              text NULL,
  ai_recommended_approach text NULL,

  -- META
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

-- ============================================================
-- CONTACT_COMPANIES (junction for contact history across companies)
-- ============================================================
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

-- ============================================================
-- INTERACTIONS (the timeline / memory)
-- ============================================================
CREATE TABLE interactions (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  org_id          uuid NULL,

  company_id      uuid NULL REFERENCES companies(id) ON DELETE SET NULL,
  contact_id      uuid NULL REFERENCES contacts(id) ON DELETE SET NULL,

  -- FACTS
  channel         channel NOT NULL,
  direction       text NOT NULL DEFAULT 'outbound', -- 'inbound' | 'outbound'
  occurred_at     timestamptz NOT NULL DEFAULT now(),
  duration_seconds integer NULL, -- for calls
  outcome         interaction_outcome NULL,

  -- QUO DATA (pasted by user)
  quo_transcript  text NULL,
  quo_summary     text NULL,

  -- AI PROCESSED OUTPUT
  ai_crm_notes        text NULL,
  ai_pain_points       jsonb NULL DEFAULT '[]'::jsonb,
  ai_buying_signals    jsonb NULL DEFAULT '[]'::jsonb,
  ai_objections        jsonb NULL DEFAULT '[]'::jsonb,
  ai_promises_made     jsonb NULL DEFAULT '[]'::jsonb, -- promises WE made
  ai_promises_received jsonb NULL DEFAULT '[]'::jsonb, -- promises THEY made
  ai_key_quotes        jsonb NULL DEFAULT '[]'::jsonb,
  ai_sentiment         text NULL,
  ai_interest_level    smallint NULL CHECK (ai_interest_level BETWEEN 0 AND 100),
  ai_summary           text NULL,
  ai_company_updates   jsonb NULL DEFAULT '{}'::jsonb, -- changes to company record
  ai_contact_updates   jsonb NULL DEFAULT '{}'::jsonb, -- changes to contact record

  -- META
  source          data_source NOT NULL DEFAULT 'manual',
  tags            text[] NULL DEFAULT '{}',
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_interactions_user_id ON interactions(user_id);
CREATE INDEX idx_interactions_company ON interactions(company_id);
CREATE INDEX idx_interactions_contact ON interactions(contact_id);
CREATE INDEX idx_interactions_occurred ON interactions(user_id, occurred_at DESC);
CREATE INDEX idx_interactions_channel ON interactions(user_id, channel);
CREATE INDEX idx_interactions_outcome ON interactions(user_id, outcome);

-- ============================================================
-- ACTION_ITEMS (follow-ups, callbacks, to-dos)
-- ============================================================
CREATE TABLE action_items (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  org_id          uuid NULL,

  interaction_id  uuid NULL REFERENCES interactions(id) ON DELETE SET NULL,
  company_id      uuid NULL REFERENCES companies(id) ON DELETE SET NULL,
  contact_id      uuid NULL REFERENCES contacts(id) ON DELETE SET NULL,

  title           text NOT NULL,
  description     text NULL,
  due_date        date NULL,
  due_time        time NULL,
  status          action_status NOT NULL DEFAULT 'pending',
  priority        smallint NOT NULL DEFAULT 3 CHECK (priority BETWEEN 1 AND 5), -- 1=highest
  action_type     text NULL, -- 'follow_up_call', 'send_email', 'send_proposal', 'linkedin', 'research', 'other'

  source          data_source NOT NULL DEFAULT 'manual',
  completed_at    timestamptz NULL,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_action_items_user_due ON action_items(user_id, status, due_date);
CREATE INDEX idx_action_items_company ON action_items(company_id);

-- ============================================================
-- EMAILS (generated and sent)
-- ============================================================
CREATE TABLE emails (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  org_id          uuid NULL,

  interaction_id  uuid NULL REFERENCES interactions(id) ON DELETE SET NULL,
  company_id      uuid NULL REFERENCES companies(id) ON DELETE SET NULL,
  contact_id      uuid NULL REFERENCES contacts(id) ON DELETE SET NULL,

  -- EMAIL DATA
  variant         text NOT NULL, -- 'professional', 'friendly', 'executive', 'linkedin', 'sms', 'proposal'
  subject         text NULL,
  body            text NOT NULL,
  to_email        text NULL,
  to_name         text NULL,

  -- STATUS
  is_sent         boolean NOT NULL DEFAULT false,
  sent_at         timestamptz NULL,
  resend_id       text NULL, -- Resend message ID
  opened_at       timestamptz NULL,
  clicked_at      timestamptz NULL,

  created_at      timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_emails_user ON emails(user_id);
CREATE INDEX idx_emails_company ON emails(company_id);
CREATE INDEX idx_emails_interaction ON emails(interaction_id);

-- ============================================================
-- COACHING_SCORES (per-interaction coaching)
-- ============================================================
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

-- ============================================================
-- PATTERNS (learned from successful calls)
-- ============================================================
CREATE TABLE patterns (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,

  pattern_type    text NOT NULL, -- 'opening', 'question', 'rebuttal', 'closing', 'rapport', 'discovery'
  pattern_text    text NOT NULL,
  context         text NULL, -- when this works
  success_count   integer NOT NULL DEFAULT 1,
  company_types   company_type[] NULL DEFAULT '{}',
  regions         text[] NULL DEFAULT '{}',
  roles           text[] NULL DEFAULT '{}', -- contact roles this works with

  source_interactions uuid[] NULL DEFAULT '{}', -- which interactions this came from
  ai_effectiveness_score smallint NULL CHECK (ai_effectiveness_score BETWEEN 0 AND 100),

  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_patterns_user ON patterns(user_id, pattern_type);

-- ============================================================
-- DAILY_BRIEFS (morning manager reports)
-- ============================================================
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

-- ============================================================
-- LEAD_IMPORTS (bulk import tracking)
-- ============================================================
CREATE TABLE lead_imports (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,

  file_name       text NOT NULL,
  file_path       text NULL, -- Supabase Storage path
  total_rows      integer NOT NULL DEFAULT 0,
  imported_count  integer NOT NULL DEFAULT 0,
  skipped_count   integer NOT NULL DEFAULT 0,
  error_count     integer NOT NULL DEFAULT 0,
  errors          jsonb NULL DEFAULT '[]'::jsonb,
  column_mapping  jsonb NULL DEFAULT '{}'::jsonb,
  status          text NOT NULL DEFAULT 'pending', -- 'pending', 'processing', 'completed', 'failed'

  created_at      timestamptz NOT NULL DEFAULT now(),
  completed_at    timestamptz NULL
);

-- ============================================================
-- EMBEDDINGS SCHEMA (semantic search)
-- ============================================================
CREATE SCHEMA IF NOT EXISTS embeddings;

CREATE TABLE embeddings.interactions (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  interaction_id  uuid NOT NULL REFERENCES public.interactions(id) ON DELETE CASCADE,
  user_id         uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  content         text NOT NULL, -- the text that was embedded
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

CREATE INDEX idx_emb_companies_vec ON embeddings.companies
  USING ivfflat (embedding vector_cosine_ops) WITH (lists = 100);

-- ============================================================
-- UPDATED_AT TRIGGERS
-- ============================================================
CREATE OR REPLACE FUNCTION update_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_companies_updated_at
  BEFORE UPDATE ON companies
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

CREATE TRIGGER trg_contacts_updated_at
  BEFORE UPDATE ON contacts
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

CREATE TRIGGER trg_interactions_updated_at
  BEFORE UPDATE ON interactions
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

CREATE TRIGGER trg_action_items_updated_at
  BEFORE UPDATE ON action_items
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

CREATE TRIGGER trg_patterns_updated_at
  BEFORE UPDATE ON patterns
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- ============================================================
-- ROW LEVEL SECURITY
-- ============================================================
ALTER TABLE companies ENABLE ROW LEVEL SECURITY;
ALTER TABLE contacts ENABLE ROW LEVEL SECURITY;
ALTER TABLE interactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE action_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE emails ENABLE ROW LEVEL SECURITY;
ALTER TABLE coaching_scores ENABLE ROW LEVEL SECURITY;
ALTER TABLE coaching_summaries ENABLE ROW LEVEL SECURITY;
ALTER TABLE patterns ENABLE ROW LEVEL SECURITY;
ALTER TABLE daily_briefs ENABLE ROW LEVEL SECURITY;
ALTER TABLE lead_imports ENABLE ROW LEVEL SECURITY;
ALTER TABLE contact_companies ENABLE ROW LEVEL SECURITY;
ALTER TABLE embeddings.interactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE embeddings.companies ENABLE ROW LEVEL SECURITY;

-- Phase 1: Single-user policies
CREATE POLICY "Users see own companies"
  ON companies FOR ALL USING (auth.uid() = user_id);
CREATE POLICY "Users see own contacts"
  ON contacts FOR ALL USING (auth.uid() = user_id);
CREATE POLICY "Users see own interactions"
  ON interactions FOR ALL USING (auth.uid() = user_id);
CREATE POLICY "Users see own action_items"
  ON action_items FOR ALL USING (auth.uid() = user_id);
CREATE POLICY "Users see own emails"
  ON emails FOR ALL USING (auth.uid() = user_id);
CREATE POLICY "Users see own coaching_scores"
  ON coaching_scores FOR ALL USING (auth.uid() = user_id);
CREATE POLICY "Users see own coaching_summaries"
  ON coaching_summaries FOR ALL USING (auth.uid() = user_id);
CREATE POLICY "Users see own patterns"
  ON patterns FOR ALL USING (auth.uid() = user_id);
CREATE POLICY "Users see own daily_briefs"
  ON daily_briefs FOR ALL USING (auth.uid() = user_id);
CREATE POLICY "Users see own lead_imports"
  ON lead_imports FOR ALL USING (auth.uid() = user_id);
CREATE POLICY "Users see own contact_companies"
  ON contact_companies FOR ALL
  USING (contact_id IN (SELECT id FROM contacts WHERE user_id = auth.uid()));
CREATE POLICY "Users see own interaction_embeddings"
  ON embeddings.interactions FOR ALL USING (auth.uid() = user_id);
CREATE POLICY "Users see own company_embeddings"
  ON embeddings.companies FOR ALL USING (auth.uid() = user_id);

-- ============================================================
-- FULL TEXT SEARCH
-- ============================================================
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

ALTER TABLE contacts ADD COLUMN fts tsvector
  GENERATED ALWAYS AS (
    setweight(to_tsvector('english', coalesce(first_name, '') || ' ' || coalesce(last_name, '')), 'A') ||
    setweight(to_tsvector('english', coalesce(title, '')), 'B') ||
    setweight(to_tsvector('english', coalesce(notes, '')), 'C')
  ) STORED;
CREATE INDEX idx_contacts_fts ON contacts USING gin(fts);

ALTER TABLE interactions ADD COLUMN fts tsvector
  GENERATED ALWAYS AS (
    setweight(to_tsvector('english', coalesce(ai_crm_notes, '')), 'A') ||
    setweight(to_tsvector('english', coalesce(ai_summary, '')), 'B') ||
    setweight(to_tsvector('english', coalesce(quo_summary, '')), 'C') ||
    setweight(to_tsvector('english', coalesce(quo_transcript, '')), 'D')
  ) STORED;
CREATE INDEX idx_interactions_fts ON interactions USING gin(fts);

-- ============================================================
-- SEMANTIC SEARCH FUNCTION
-- ============================================================
CREATE OR REPLACE FUNCTION search_interactions(
  query_embedding vector(1536),
  match_user_id uuid,
  match_threshold float DEFAULT 0.7,
  match_count int DEFAULT 10
)
RETURNS TABLE (
  interaction_id uuid,
  similarity float
)
LANGUAGE sql STABLE
AS $$
  SELECT
    ei.interaction_id,
    1 - (ei.embedding <=> query_embedding) as similarity
  FROM embeddings.interactions ei
  WHERE ei.user_id = match_user_id
    AND 1 - (ei.embedding <=> query_embedding) > match_threshold
  ORDER BY ei.embedding <=> query_embedding
  LIMIT match_count;
$$;

-- Full-text universal search function
CREATE OR REPLACE FUNCTION universal_search(
  search_query text,
  search_user_id uuid,
  result_limit int DEFAULT 20
)
RETURNS TABLE (
  result_type text,
  result_id uuid,
  result_title text,
  result_subtitle text,
  result_snippet text,
  relevance float
)
LANGUAGE sql STABLE
AS $$
  -- Companies
  SELECT
    'company'::text,
    c.id,
    c.name,
    c.company_type::text || ' · ' || coalesce(c.city, '') || ', ' || coalesce(c.state, ''),
    coalesce(c.ai_summary, c.notes, ''),
    ts_rank(c.fts, websearch_to_tsquery('english', search_query))::float
  FROM companies c
  WHERE c.user_id = search_user_id
    AND c.fts @@ websearch_to_tsquery('english', search_query)

  UNION ALL

  -- Contacts
  SELECT
    'contact'::text,
    ct.id,
    ct.first_name || ' ' || coalesce(ct.last_name, ''),
    coalesce(ct.title, '') || coalesce(' at ' || comp.name, ''),
    coalesce(ct.ai_summary, ct.notes, ''),
    ts_rank(ct.fts, websearch_to_tsquery('english', search_query))::float
  FROM contacts ct
  LEFT JOIN companies comp ON ct.primary_company_id = comp.id
  WHERE ct.user_id = search_user_id
    AND ct.fts @@ websearch_to_tsquery('english', search_query)

  UNION ALL

  -- Interactions
  SELECT
    'interaction'::text,
    i.id,
    coalesce(comp.name, 'Unknown') || ' — ' || i.channel::text,
    to_char(i.occurred_at, 'Mon DD, YYYY'),
    coalesce(i.ai_summary, i.ai_crm_notes, left(i.quo_summary, 200)),
    ts_rank(i.fts, websearch_to_tsquery('english', search_query))::float
  FROM interactions i
  LEFT JOIN companies comp ON i.company_id = comp.id
  WHERE i.user_id = search_user_id
    AND i.fts @@ websearch_to_tsquery('english', search_query)

  ORDER BY relevance DESC
  LIMIT result_limit;
$$;

-- ============================================================
-- EXTENSIONS REQUIRED
-- ============================================================
-- Run these in Supabase SQL editor:
-- CREATE EXTENSION IF NOT EXISTS vector;
-- CREATE EXTENSION IF NOT EXISTS pg_trgm;
-- CREATE EXTENSION IF NOT EXISTS pg_cron;
```

---

## 4. PROJECT STRUCTURE

```
vanessa/
├── .env.local                          # Local environment variables
├── .env.example                        # Template for env vars
├── next.config.ts                      # Next.js configuration
├── tailwind.config.ts                  # Tailwind + shadcn/ui config
├── tsconfig.json                       # TypeScript configuration
├── package.json
├── middleware.ts                        # Auth middleware (Supabase)
│
├── supabase/
│   ├── migrations/
│   │   ├── 00001_extensions.sql
│   │   ├── 00002_enums.sql
│   │   ├── 00003_companies.sql
│   │   ├── 00004_contacts.sql
│   │   ├── 00005_interactions.sql
│   │   ├── 00006_action_items.sql
│   │   ├── 00007_emails.sql
│   │   ├── 00008_coaching.sql
│   │   ├── 00009_patterns.sql
│   │   ├── 00010_daily_briefs.sql
│   │   ├── 00011_lead_imports.sql
│   │   ├── 00012_embeddings.sql
│   │   ├── 00013_search_functions.sql
│   │   └── 00014_rls_policies.sql
│   └── seed.sql
│
├── src/
│   ├── app/
│   │   ├── layout.tsx                  # Root layout with providers
│   │   ├── page.tsx                    # Landing / redirect to dashboard
│   │   ├── globals.css                 # Tailwind base + custom tokens
│   │   │
│   │   ├── (auth)/
│   │   │   ├── login/page.tsx
│   │   │   ├── signup/page.tsx
│   │   │   └── callback/route.ts       # OAuth callback
│   │   │
│   │   ├── (app)/                      # Authenticated layout group
│   │   │   ├── layout.tsx              # App shell: sidebar + header
│   │   │   │
│   │   │   ├── dashboard/
│   │   │   │   └── page.tsx            # Morning brief + stats + actions
│   │   │   │
│   │   │   ├── process/
│   │   │   │   └── page.tsx            # Universal Processor
│   │   │   │
│   │   │   ├── companies/
│   │   │   │   ├── page.tsx            # Company list + filters
│   │   │   │   ├── [id]/
│   │   │   │   │   └── page.tsx        # Company detail profile
│   │   │   │   └── import/
│   │   │   │       └── page.tsx        # Lead import wizard
│   │   │   │
│   │   │   ├── contacts/
│   │   │   │   ├── page.tsx            # Contact list + filters
│   │   │   │   └── [id]/
│   │   │   │       └── page.tsx        # Contact detail profile
│   │   │   │
│   │   │   ├── interactions/
│   │   │   │   ├── page.tsx            # Interaction timeline
│   │   │   │   └── [id]/
│   │   │   │       └── page.tsx        # Interaction detail + coaching
│   │   │   │
│   │   │   ├── search/
│   │   │   │   └── page.tsx            # Universal Search
│   │   │   │
│   │   │   ├── coaching/
│   │   │   │   └── page.tsx            # Coaching history + trends
│   │   │   │
│   │   │   ├── patterns/
│   │   │   │   └── page.tsx            # Pattern intelligence (Phase 2)
│   │   │   │
│   │   │   └── settings/
│   │   │       └── page.tsx            # API keys, preferences, profile
│   │   │
│   │   └── api/
│   │       ├── webhooks/
│   │       │   ├── resend/route.ts     # Email open/click tracking
│   │       │   └── n8n/route.ts        # n8n webhook receiver
│   │       └── cron/
│   │           └── morning-brief/route.ts # Vercel cron for daily brief
│   │
│   ├── lib/
│   │   ├── supabase/
│   │   │   ├── client.ts               # Browser Supabase client
│   │   │   ├── server.ts               # Server-side Supabase client
│   │   │   ├── admin.ts                # Service-role client (server only)
│   │   │   └── middleware.ts           # Auth session refresh
│   │   │
│   │   ├── ai/
│   │   │   ├── claude.ts               # Claude API client wrapper
│   │   │   ├── grok.ts                 # Grok API client wrapper
│   │   │   ├── embeddings.ts           # Embedding generation
│   │   │   └── prompts/
│   │   │       ├── lead-research.ts    # Lead Research Agent prompt
│   │   │       ├── pre-call-brief.ts   # Pre-Call Brief Agent prompt
│   │   │       ├── call-processing.ts  # Call Processing Agent prompt
│   │   │       ├── email-generation.ts # Email Agent prompt
│   │   │       ├── relationship.ts     # Relationship Intelligence prompt
│   │   │       ├── coaching.ts         # Sales Coach Agent prompt
│   │   │       ├── patterns.ts         # Pattern Intelligence prompt
│   │   │       └── daily-brief.ts      # Sales Manager Agent prompt
│   │   │
│   │   ├── validators/
│   │   │   ├── company.ts              # Zod schemas for company
│   │   │   ├── contact.ts              # Zod schemas for contact
│   │   │   ├── interaction.ts          # Zod schemas for interaction
│   │   │   ├── action-item.ts          # Zod schemas for action items
│   │   │   └── email.ts               # Zod schemas for emails
│   │   │
│   │   ├── utils/
│   │   │   ├── dates.ts                # Date formatting helpers
│   │   │   ├── format.ts              # Number/string formatting
│   │   │   └── errors.ts              # Error handling utilities
│   │   │
│   │   └── constants.ts               # App-wide constants
│   │
│   ├── actions/
│   │   ├── companies.ts                # Server actions: CRUD + research
│   │   ├── contacts.ts                 # Server actions: CRUD
│   │   ├── interactions.ts             # Server actions: CRUD + processing
│   │   ├── action-items.ts             # Server actions: CRUD
│   │   ├── emails.ts                   # Server actions: generate + send
│   │   ├── coaching.ts                 # Server actions: generate coaching
│   │   ├── search.ts                   # Server actions: universal search
│   │   ├── import.ts                   # Server actions: lead import
│   │   ├── dashboard.ts               # Server actions: dashboard data
│   │   └── process.ts                 # Server action: Universal Processor
│   │
│   ├── components/
│   │   ├── ui/                         # shadcn/ui primitives (auto-added)
│   │   │
│   │   ├── layout/
│   │   │   ├── app-sidebar.tsx         # Main navigation sidebar
│   │   │   ├── app-header.tsx          # Top bar with search + user
│   │   │   ├── mobile-nav.tsx          # Bottom nav for mobile
│   │   │   └── page-header.tsx         # Page title + actions
│   │   │
│   │   ├── dashboard/
│   │   │   ├── morning-brief.tsx       # Morning brief card
│   │   │   ├── stats-row.tsx           # KPI stats
│   │   │   ├── action-items-today.tsx  # Today's action items
│   │   │   ├── hot-leads.tsx           # Hot leads widget
│   │   │   └── recent-activity.tsx     # Recent interactions
│   │   │
│   │   ├── companies/
│   │   │   ├── company-card.tsx        # List item card
│   │   │   ├── company-filters.tsx     # Filter bar
│   │   │   ├── company-form.tsx        # Create/edit form
│   │   │   ├── company-profile.tsx     # Full profile view
│   │   │   ├── company-timeline.tsx    # Interaction timeline
│   │   │   ├── company-facts.tsx       # Facts section
│   │   │   ├── company-ai.tsx          # AI insights section
│   │   │   └── company-contacts.tsx    # Linked contacts
│   │   │
│   │   ├── contacts/
│   │   │   ├── contact-card.tsx
│   │   │   ├── contact-form.tsx
│   │   │   ├── contact-profile.tsx
│   │   │   └── contact-history.tsx
│   │   │
│   │   ├── interactions/
│   │   │   ├── interaction-card.tsx
│   │   │   ├── interaction-detail.tsx
│   │   │   └── interaction-timeline.tsx
│   │   │
│   │   ├── process/
│   │   │   ├── processor-form.tsx       # Main paste + process form
│   │   │   ├── processor-results.tsx    # Results display after processing
│   │   │   ├── entity-matcher.tsx       # Match/create company & contact
│   │   │   └── processing-progress.tsx  # Step-by-step progress indicator
│   │   │
│   │   ├── emails/
│   │   │   ├── email-variants.tsx       # Multiple generated variants
│   │   │   ├── email-editor.tsx         # Edit before sending
│   │   │   └── email-preview.tsx        # Preview before send
│   │   │
│   │   ├── coaching/
│   │   │   ├── coaching-card.tsx        # Score display
│   │   │   ├── coaching-radar.tsx       # Radar chart of dimensions
│   │   │   └── coaching-detail.tsx      # Full coaching report
│   │   │
│   │   ├── search/
│   │   │   ├── search-bar.tsx           # Global search input
│   │   │   ├── search-results.tsx       # Results display
│   │   │   └── search-filters.tsx       # Result type filters
│   │   │
│   │   └── shared/
│   │       ├── fact-badge.tsx           # Visual: "FACT" indicator
│   │       ├── ai-badge.tsx            # Visual: "AI" indicator
│   │       ├── score-ring.tsx          # Circular score display
│   │       ├── tag-input.tsx           # Tag editor
│   │       ├── empty-state.tsx         # Empty state illustrations
│   │       ├── loading-skeleton.tsx    # Loading states
│   │       ├── confirm-dialog.tsx      # Confirmation modal
│   │       └── data-table.tsx          # Reusable data table
│   │
│   └── types/
│       ├── database.ts                 # Generated Supabase types
│       ├── company.ts                  # Company domain types
│       ├── contact.ts                  # Contact domain types
│       ├── interaction.ts              # Interaction domain types
│       ├── ai.ts                       # AI response types
│       ├── coaching.ts                 # Coaching types
│       └── search.ts                   # Search result types
│
├── public/
│   ├── vanessa-logo.svg
│   └── icons/
│
└── n8n/
    ├── workflows/
    │   ├── morning-brief.json          # Daily morning brief generation
    │   ├── company-change-detection.json
    │   ├── weekly-report.json
    │   └── email-follow-up-reminder.json
    └── README.md
```

---

## 5. TYPESCRIPT INTERFACES

```typescript
// ============================================================
// src/types/company.ts
// ============================================================

export type CompanyType =
  | 'amazon_dsp'
  | 'amazon_freight'
  | 'fedex_linehaul'
  | 'fedex_pickup_delivery'
  | 'other';

export type LeadStage =
  | 'raw'
  | 'researched'
  | 'contacted'
  | 'engaged'
  | 'qualified'
  | 'proposal_sent'
  | 'negotiating'
  | 'won'
  | 'lost'
  | 'churned'
  | 'inactive';

export type DataSource =
  | 'manual'
  | 'import'
  | 'quo_transcript'
  | 'ai_research'
  | 'ai_inference'
  | 'n8n_automation'
  | 'api';

export interface Company {
  id: string;
  user_id: string;
  org_id: string | null;

  // Facts
  name: string;
  legal_name: string | null;
  company_type: CompanyType;
  dot_number: string | null;
  mc_number: string | null;
  fleet_size: number | null;
  phone: string | null;
  email: string | null;
  website: string | null;
  address_line1: string | null;
  address_line2: string | null;
  city: string | null;
  state: string | null;
  zip: string | null;
  country: string;
  region: string | null;

  owner_name: string | null;
  years_in_business: number | null;
  number_of_stations: number | null;
  service_area: string | null;

  has_internal_recruiter: boolean | null;
  currently_hiring: boolean | null;
  outsources_recruiting: boolean | null;
  recruitment_vendor: string | null;

  lead_stage: LeadStage;
  stage_changed_at: string | null;

  // AI Inference
  ai_opportunity_score: number | null;
  ai_relationship_score: number | null;
  ai_recruitment_score: number | null;
  ai_buying_probability: number | null;
  ai_sentiment: string | null;
  ai_summary: string | null;
  ai_next_action: string | null;
  ai_suggested_opener: string | null;
  ai_likely_objections: string[];
  ai_research_data: Record<string, unknown>;
  ai_last_researched_at: string | null;
  ai_confidence: number | null;

  // Meta
  source: DataSource;
  tags: string[];
  is_active: boolean;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface CompanyWithRelations extends Company {
  contacts: Contact[];
  interactions: Interaction[];
  action_items: ActionItem[];
  emails: Email[];
}

export interface CompanyCreateInput {
  name: string;
  company_type?: CompanyType;
  dot_number?: string;
  mc_number?: string;
  fleet_size?: number;
  phone?: string;
  email?: string;
  website?: string;
  address_line1?: string;
  city?: string;
  state?: string;
  zip?: string;
  owner_name?: string;
  has_internal_recruiter?: boolean;
  currently_hiring?: boolean;
  outsources_recruiting?: boolean;
  tags?: string[];
  notes?: string;
  source?: DataSource;
}

export interface CompanyUpdateInput extends Partial<CompanyCreateInput> {
  lead_stage?: LeadStage;
  is_active?: boolean;
}

// ============================================================
// src/types/contact.ts
// ============================================================

export interface Contact {
  id: string;
  user_id: string;
  org_id: string | null;

  first_name: string;
  last_name: string | null;
  title: string | null;
  role: string | null;
  phone: string | null;
  email: string | null;
  linkedin_url: string | null;
  primary_company_id: string | null;

  timezone: string | null;
  preferred_contact_method: string | null;
  best_time_to_call: string | null;
  notes: string | null;

  ai_personality_type: string | null;
  ai_communication_style: string | null;
  ai_relationship_score: number | null;
  ai_mood_last_contact: string | null;
  ai_summary: string | null;
  ai_recommended_approach: string | null;

  source: DataSource;
  tags: string[];
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface ContactWithCompany extends Contact {
  primary_company: Company | null;
}

// ============================================================
// src/types/interaction.ts
// ============================================================

export type Channel =
  | 'call'
  | 'email'
  | 'linkedin'
  | 'sms'
  | 'meeting'
  | 'proposal'
  | 'note';

export type InteractionOutcome =
  | 'connected'
  | 'voicemail'
  | 'no_answer'
  | 'gatekeeper'
  | 'callback_scheduled'
  | 'meeting_scheduled'
  | 'interested'
  | 'not_interested'
  | 'wrong_number'
  | 'do_not_call'
  | 'already_outsourcing'
  | 'has_internal_recruiter'
  | 'other';

export interface Interaction {
  id: string;
  user_id: string;
  org_id: string | null;
  company_id: string | null;
  contact_id: string | null;

  channel: Channel;
  direction: 'inbound' | 'outbound';
  occurred_at: string;
  duration_seconds: number | null;
  outcome: InteractionOutcome | null;

  quo_transcript: string | null;
  quo_summary: string | null;

  ai_crm_notes: string | null;
  ai_pain_points: string[];
  ai_buying_signals: string[];
  ai_objections: string[];
  ai_promises_made: string[];
  ai_promises_received: string[];
  ai_key_quotes: string[];
  ai_sentiment: string | null;
  ai_interest_level: number | null;
  ai_summary: string | null;
  ai_company_updates: Record<string, unknown>;
  ai_contact_updates: Record<string, unknown>;

  source: DataSource;
  tags: string[];
  created_at: string;
  updated_at: string;
}

export interface InteractionWithRelations extends Interaction {
  company: Company | null;
  contact: Contact | null;
  coaching_summary: CoachingSummary | null;
  coaching_scores: CoachingScore[];
  action_items: ActionItem[];
  emails: Email[];
}

// ============================================================
// src/types/ai.ts
// ============================================================

/** Output shape from the Call Processing Agent */
export interface CallProcessingResult {
  crm_notes: string;
  summary: string;
  sentiment: string;
  interest_level: number;

  pain_points: string[];
  buying_signals: string[];
  objections: string[];
  promises_made: string[];
  promises_received: string[];
  key_quotes: string[];

  company_updates: {
    fleet_size?: number;
    currently_hiring?: boolean;
    has_internal_recruiter?: boolean;
    outsources_recruiting?: boolean;
    recruitment_vendor?: string;
    owner_name?: string;
    number_of_stations?: number;
    service_area?: string;
    suggested_stage?: LeadStage;
    [key: string]: unknown;
  };

  contact_updates: {
    title?: string;
    role?: string;
    preferred_contact_method?: string;
    best_time_to_call?: string;
    personality_notes?: string;
    communication_style?: string;
    [key: string]: unknown;
  };

  action_items: Array<{
    title: string;
    description?: string;
    due_date?: string;
    priority: number;
    action_type: string;
  }>;

  follow_up_date: string | null;
  outcome: InteractionOutcome;
}

/** Output shape from the Email Agent */
export interface EmailGenerationResult {
  variants: Array<{
    variant: 'professional' | 'friendly' | 'executive' | 'linkedin' | 'sms' | 'proposal';
    subject: string | null;
    body: string;
  }>;
}

/** Output shape from the Sales Coach Agent */
export interface CoachingResult {
  scores: Array<{
    dimension: CoachingDimension;
    score: number;
    explanation: string;
    suggestion: string;
  }>;
  overall_score: number;
  strengths: string[];
  improvements: string[];
  specific_coaching: string;
  best_moment: string | null;
  missed_opportunity: string | null;
}

/** Output shape from the Lead Research Agent */
export interface LeadResearchResult {
  fleet_size: number | null;
  owner_name: string | null;
  dot_info: Record<string, unknown>;
  decision_makers: Array<{
    name: string;
    title: string;
    linkedin_url?: string;
  }>;
  hiring_signals: string[];
  recruitment_likelihood: number;
  opportunity_score: number;
  suggested_opener: string;
  likely_objections: string[];
  confidence: number;
  research_summary: string;
  sources: string[];
}

/** Output shape from the Pre-Call Brief Agent */
export interface PreCallBriefResult {
  company_name: string;
  contact_name: string;
  timeline_summary: string;
  hiring_status: string;
  fleet_info: string;
  pain_points: string[];
  what_changed: string[];
  suggested_opener: string;
  questions_to_ask: string[];
  things_not_to_mention: string[];
}

/** Output shape from the Sales Manager Agent */
export interface DailyBriefResult {
  priorities: Array<{
    company_id: string;
    company_name: string;
    reason: string;
    suggested_action: string;
  }>;
  follow_ups_due: Array<{
    action_item_id: string;
    company_name: string;
    contact_name: string;
    description: string;
    due_date: string;
  }>;
  hot_leads: Array<{
    company_id: string;
    company_name: string;
    score: number;
    reason: string;
  }>;
  companies_changing: Array<{
    company_id: string;
    company_name: string;
    change: string;
  }>;
  recommendations: string[];
  stats: {
    total_companies: number;
    total_contacts: number;
    calls_this_week: number;
    emails_this_week: number;
    pending_follow_ups: number;
    overdue_items: number;
  };
  full_brief: string;
}

// ============================================================
// src/types/coaching.ts
// ============================================================

export type CoachingDimension =
  | 'energy'
  | 'confidence'
  | 'listening'
  | 'discovery'
  | 'rapport'
  | 'empathy'
  | 'questions'
  | 'closing'
  | 'professionalism';

export interface CoachingScore {
  id: string;
  user_id: string;
  interaction_id: string;
  dimension: CoachingDimension;
  score: number;
  explanation: string;
  suggestion: string | null;
  created_at: string;
}

export interface CoachingSummary {
  id: string;
  user_id: string;
  interaction_id: string;
  overall_score: number;
  strengths: string[];
  improvements: string[];
  specific_coaching: string;
  best_moment: string | null;
  missed_opportunity: string | null;
  created_at: string;
}

// ============================================================
// src/types/search.ts
// ============================================================

export interface SearchResult {
  result_type: 'company' | 'contact' | 'interaction';
  result_id: string;
  result_title: string;
  result_subtitle: string;
  result_snippet: string;
  relevance: number;
}

export type ActionStatus = 'pending' | 'completed' | 'overdue' | 'cancelled';

export interface ActionItem {
  id: string;
  user_id: string;
  org_id: string | null;
  interaction_id: string | null;
  company_id: string | null;
  contact_id: string | null;
  title: string;
  description: string | null;
  due_date: string | null;
  due_time: string | null;
  status: ActionStatus;
  priority: number;
  action_type: string | null;
  source: DataSource;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface Email {
  id: string;
  user_id: string;
  org_id: string | null;
  interaction_id: string | null;
  company_id: string | null;
  contact_id: string | null;
  variant: string;
  subject: string | null;
  body: string;
  to_email: string | null;
  to_name: string | null;
  is_sent: boolean;
  sent_at: string | null;
  resend_id: string | null;
  opened_at: string | null;
  clicked_at: string | null;
  created_at: string;
}
```

---

## 6. AI AGENT ARCHITECTURE

### 6.1 Agent Orchestration Pattern

Every AI agent follows a consistent pattern:

1. **Prompt Template** — A TypeScript function that builds the system prompt and user message with all necessary context injected.
2. **API Call** — A call to Claude (primary) or Grok (for research augmentation) with structured output instructions.
3. **Response Parser** — Parses the AI response into the typed interface using JSON extraction with fallback parsing.
4. **Database Writer** — Writes parsed results to the appropriate tables.
5. **Error Handler** — Graceful degradation if AI fails; user sees partial results and can retry.

```
User Action
    │
    ▼
Server Action (src/actions/*.ts)
    │
    ├── Gather context from DB
    │
    ├── Build prompt (src/lib/ai/prompts/*.ts)
    │
    ├── Call AI API (src/lib/ai/claude.ts)
    │
    ├── Parse response into typed struct
    │
    ├── Validate with Zod
    │
    ├── Write to database
    │
    ├── Generate embedding (if applicable)
    │
    └── Return result to UI
```

### 6.2 Agent Specifications

**Agent 1: Lead Research Agent**

- Input: Company name, DOT number, company type, any known data.
- Context injected: Existing company record, any contacts, any prior interactions.
- AI model: Claude (with Grok as fallback for web research context).
- Output: `LeadResearchResult` — fleet data, decision makers, hiring signals, opportunity score, suggested opener, objections, confidence.
- Writes to: `companies` (AI columns), `contacts` (new decision makers found).
- Embedding: Company research summary embedded for semantic search.

**Agent 2: Pre-Call Brief Agent**

- Input: Company ID, Contact ID (optional).
- Context injected: Full company record, all contacts at company, last 10 interactions, all action items, all promises made/received, all pain points across interactions.
- AI model: Claude.
- Output: `PreCallBriefResult` — 10-second brief with company, contact, timeline, hiring, fleet, pain points, changes, opener, questions, things NOT to mention.
- Writes to: Nothing (ephemeral; displayed in UI only).
- Note: The brief is the most time-sensitive agent. It must respond in under 3 seconds. Use streaming.

**Agent 3: Call Processing Agent**

- Input: QUO transcript, QUO summary, company ID, contact ID.
- Context injected: Full company record, contact record, last 5 interactions with this company, all active action items, all promises.
- AI model: Claude.
- Output: `CallProcessingResult` — CRM notes, timeline, relationship updates, pain points, buying signals, action items, follow-up date, company updates, contact updates.
- Writes to: `interactions`, `action_items`, `companies` (updates), `contacts` (updates).
- Embedding: Interaction summary + CRM notes embedded.
- Post-processing: Automatically triggers Email Agent and Coaching Agent.

**Agent 4: Email Agent**

- Input: Interaction ID (for post-call emails) OR company/contact ID (for cold outreach).
- Context injected: Full interaction record, company record, contact record, last 5 interactions, promises, pain points, relationship history.
- AI model: Claude.
- Output: `EmailGenerationResult` — 6 variants: professional, friendly, executive, LinkedIn, SMS, proposal.
- Writes to: `emails` (as drafts, not sent).

**Agent 5: Relationship Intelligence Agent**

- This is not a standalone agent. It is an accumulation layer. Every interaction processed by Agent 3 feeds into the relationship graph. The relationship score on companies and contacts is recalculated after every interaction based on:
  - Recency of contact
  - Frequency of contact
  - Sentiment trajectory
  - Promises kept vs. broken
  - Interest level trajectory
  - Engagement depth (calls vs. voicemails)

**Agent 6: Sales Coach Agent**

- Input: Interaction ID (must have transcript).
- Context injected: Full transcript, summary, outcome, the user's historical coaching scores (for trend).
- AI model: Claude.
- Output: `CoachingResult` — scores across 9 dimensions, overall score, strengths, improvements, specific coaching, best moment, missed opportunity.
- Writes to: `coaching_scores`, `coaching_summaries`.

**Agent 7: Pattern Intelligence Agent** (Phase 2)

- Input: Triggered after every 10 processed calls, or on-demand.
- Context injected: All interactions with outcome = 'interested' or 'meeting_scheduled', their transcripts, coaching scores.
- AI model: Claude.
- Output: Identified patterns — best openings, best questions, best rebuttals, indexed by company type, region, and contact role.
- Writes to: `patterns`.

**Agent 8: Sales Manager Agent**

- Input: Triggered daily via cron (Vercel cron or n8n).
- Context injected: All companies with pending follow-ups, all overdue action items, companies with recent interactions, hot leads (high opportunity score), weekly stats.
- AI model: Claude.
- Output: `DailyBriefResult` — priorities, follow-ups, hot leads, changing companies, recommendations, stats, full brief narrative.
- Writes to: `daily_briefs`.

### 6.3 Prompt Engineering Principles

Every prompt follows these rules:

1. **Role definition**: "You are Vanessa, an AI Sales Intelligence Agent for a Sales Development Representative selling recruitment and operations support services to Amazon DSPs, Amazon Freight Partners, FedEx Linehaul Contractors, and FedEx Pickup & Delivery Contractors."
2. **Context injection**: All relevant data is injected as structured XML blocks within the prompt.
3. **Output format**: JSON only. Every prompt ends with: "Respond with ONLY valid JSON matching this exact schema: ..."
4. **Facts vs. inference**: Prompts explicitly instruct the AI to distinguish between factual extraction (from transcript) and inferred conclusions.
5. **No hallucination**: "Do not invent information not present in the transcript. If uncertain, set the field to null."
6. **Domain expertise**: Prompts include domain context about DSPs, freight partners, fleet operations, and recruitment services.

---

## 7. API ENDPOINTS & SERVER ACTIONS

All data mutations go through Next.js Server Actions (not API routes). API routes are reserved for webhooks and cron jobs only.

### 7.1 Server Actions

```
src/actions/companies.ts
  - getCompanies(filters)        → Company[]
  - getCompany(id)               → CompanyWithRelations
  - createCompany(input)         → Company
  - updateCompany(id, input)     → Company
  - deleteCompany(id)            → void
  - researchCompany(id)          → LeadResearchResult
  - getPreCallBrief(companyId, contactId?) → PreCallBriefResult

src/actions/contacts.ts
  - getContacts(filters)         → ContactWithCompany[]
  - getContact(id)               → Contact + interactions + companies
  - createContact(input)         → Contact
  - updateContact(id, input)     → Contact
  - deleteContact(id)            → void
  - linkContactToCompany(contactId, companyId) → void

src/actions/interactions.ts
  - getInteractions(filters)     → InteractionWithRelations[]
  - getInteraction(id)           → InteractionWithRelations
  - createInteraction(input)     → Interaction
  - deleteInteraction(id)        → void

src/actions/process.ts
  - processCall(input: {
      quo_transcript: string;
      quo_summary: string;
      company_id?: string;
      contact_id?: string;
      channel?: Channel;
      direction?: string;
      occurred_at?: string;
    }) → {
      interaction: Interaction;
      processing_result: CallProcessingResult;
      coaching_result: CoachingResult;
      email_result: EmailGenerationResult;
      company_updates: Partial<Company>;
      contact_updates: Partial<Contact>;
      action_items: ActionItem[];
    }

src/actions/emails.ts
  - generateEmails(interactionId) → EmailGenerationResult
  - sendEmail(emailId)           → { sent: boolean; resend_id: string }
  - getEmails(filters)           → Email[]

src/actions/coaching.ts
  - getCoaching(interactionId)   → { scores: CoachingScore[]; summary: CoachingSummary }
  - getCoachingTrends(dateRange) → { dimension: string; scores: number[] }[]

src/actions/search.ts
  - universalSearch(query)       → SearchResult[]
  - semanticSearch(query)        → SearchResult[]

src/actions/action-items.ts
  - getActionItems(filters)      → ActionItem[]
  - updateActionItem(id, input)  → ActionItem
  - completeActionItem(id)       → ActionItem

src/actions/dashboard.ts
  - getDashboardData()           → {
      stats: DashboardStats;
      morning_brief: DailyBriefResult | null;
      action_items_today: ActionItem[];
      hot_leads: Company[];
      recent_interactions: Interaction[];
    }

src/actions/import.ts
  - parseImportFile(formData)    → { headers: string[]; preview: Record<string, string>[] }
  - executeImport(importId, mapping) → { imported: number; skipped: number; errors: any[] }
```

### 7.2 API Routes (Webhooks & Cron Only)

```
POST /api/webhooks/resend          — Resend email event webhooks (open, click, bounce)
POST /api/webhooks/n8n             — n8n workflow callbacks
GET  /api/cron/morning-brief       — Vercel cron: generate daily brief (protected by CRON_SECRET)
```

---

## 8. VALIDATION SCHEMAS

All inputs validated with Zod on both client and server.

```typescript
// src/lib/validators/company.ts
import { z } from 'zod';

export const companyCreateSchema = z.object({
  name: z.string().min(1, 'Company name is required').max(255),
  company_type: z.enum([
    'amazon_dsp', 'amazon_freight', 'fedex_linehaul',
    'fedex_pickup_delivery', 'other'
  ]).default('other'),
  dot_number: z.string().max(20).nullable().optional(),
  mc_number: z.string().max(20).nullable().optional(),
  fleet_size: z.number().int().min(0).nullable().optional(),
  phone: z.string().max(20).nullable().optional(),
  email: z.string().email().nullable().optional().or(z.literal('')),
  website: z.string().url().nullable().optional().or(z.literal('')),
  address_line1: z.string().max(255).nullable().optional(),
  city: z.string().max(100).nullable().optional(),
  state: z.string().max(50).nullable().optional(),
  zip: z.string().max(20).nullable().optional(),
  owner_name: z.string().max(255).nullable().optional(),
  has_internal_recruiter: z.boolean().nullable().optional(),
  currently_hiring: z.boolean().nullable().optional(),
  outsources_recruiting: z.boolean().nullable().optional(),
  tags: z.array(z.string().max(50)).max(20).optional(),
  notes: z.string().max(5000).nullable().optional(),
  source: z.enum([
    'manual', 'import', 'quo_transcript', 'ai_research',
    'ai_inference', 'n8n_automation', 'api'
  ]).default('manual'),
});

export const companyUpdateSchema = companyCreateSchema.partial().extend({
  lead_stage: z.enum([
    'raw', 'researched', 'contacted', 'engaged', 'qualified',
    'proposal_sent', 'negotiating', 'won', 'lost', 'churned', 'inactive'
  ]).optional(),
  is_active: z.boolean().optional(),
});

// src/lib/validators/interaction.ts
export const processCallSchema = z.object({
  quo_transcript: z.string().min(10, 'Transcript is required'),
  quo_summary: z.string().optional().default(''),
  company_id: z.string().uuid().nullable().optional(),
  contact_id: z.string().uuid().nullable().optional(),
  channel: z.enum([
    'call', 'email', 'linkedin', 'sms', 'meeting', 'proposal', 'note'
  ]).default('call'),
  direction: z.enum(['inbound', 'outbound']).default('outbound'),
  occurred_at: z.string().datetime().optional(),
});
```

---

## 9. SECURITY CONSIDERATIONS

### 9.1 Authentication
- Supabase Auth with email/password and magic links.
- JWT tokens validated on every Server Action via `createServerClient`.
- No API routes exposed without authentication (webhooks use secret-based verification).

### 9.2 Authorization
- Every database table has RLS enabled.
- Every RLS policy scoped to `auth.uid() = user_id`.
- Server Actions verify `auth.uid()` before any operation.
- No direct database access from the client; all through Server Actions.

### 9.3 Input Validation
- All user inputs validated with Zod before database writes.
- SQL injection prevented by Supabase parameterized queries.
- XSS prevented by React's default escaping + no `dangerouslySetInnerHTML`.

### 9.4 API Key Security
- AI API keys stored in environment variables on Vercel (server-only).
- Never exposed to the browser.
- Resend API key server-side only.
- n8n webhook secret for request verification.

### 9.5 Rate Limiting
- AI operations rate-limited at the application level (max 10 concurrent AI calls per user).
- Import operations capped at 1000 rows per import.
- Email sends capped at 50 per day per user.

### 9.6 Data Privacy
- All data scoped to user via RLS.
- Transcript data stored encrypted at rest (Supabase default).
- No data shared between users in Phase 1.
- GDPR-ready: user can export/delete all their data.

---

## 10. ERROR HANDLING STRATEGY

### 10.1 Server Action Errors

Every server action returns a discriminated union:

```typescript
type ActionResult<T> =
  | { success: true; data: T }
  | { success: false; error: string; code: ErrorCode };

type ErrorCode =
  | 'UNAUTHORIZED'
  | 'NOT_FOUND'
  | 'VALIDATION_ERROR'
  | 'AI_ERROR'
  | 'DATABASE_ERROR'
  | 'RATE_LIMIT'
  | 'UNKNOWN';
```

### 10.2 AI Failure Modes

- **Timeout**: Claude calls have a 60-second timeout. If exceeded, return partial results with a retry option.
- **Invalid JSON**: If Claude returns malformed JSON, attempt repair (strip markdown fences, find JSON block). If still invalid, return raw text with an error flag.
- **Rate limit**: Exponential backoff with 3 retries, then fail gracefully.
- **Content filter**: If Claude refuses (unlikely for business content), fall back to Grok.

### 10.3 UI Error States

- Every page has error boundaries.
- Failed AI operations show inline error with "Retry" button.
- Form validation errors shown inline next to fields.
- Network errors trigger a toast notification.
- Loading states use skeleton components, never spinners.

---

## 11. TESTING STRATEGY

### 11.1 Unit Tests (Vitest)
- All Zod validators.
- All utility functions.
- AI prompt builders (test that context is correctly injected).
- AI response parsers (test with sample Claude responses).

### 11.2 Integration Tests
- Server Actions against a test Supabase instance.
- AI agent integration tests with recorded API responses.
- Import pipeline with sample CSV/Excel files.

### 11.3 E2E Tests (Playwright)
- Login flow.
- Create company → Research → Pre-call brief.
- Process call flow: paste transcript → review results → approve.
- Search flow: type query → click result → view detail.
- Import flow: upload file → map columns → import.

### 11.4 AI Quality Tests
- Maintain a corpus of 20 sample transcripts with expected outputs.
- Run all agents against the corpus monthly.
- Score output quality: entity extraction accuracy, action item completeness, coaching consistency.

---

## 12. DEVELOPMENT PLAN — MODULE BUILD ORDER

Phase 1 is broken into 12 implementation modules, each self-contained and buildable in sequence. Each module produces working, usable functionality.

### Module 1: Project Scaffold & Authentication
Foundation: Next.js 15 project, Supabase integration, auth flows, app shell layout, middleware, environment configuration. After this module, the user can sign up, log in, and see an empty dashboard.

### Module 2: Database Schema & Migrations
All Supabase migrations, RLS policies, enums, indexes, full-text search, embedding tables, and database functions. After this module, the database is production-ready.

### Module 3: Company Management
Company CRUD, list view with filters, detail profile page with facts/AI sections visually separated, create/edit forms, validation. After this module, the user can add and manage companies.

### Module 4: Contact Management
Contact CRUD, list view, detail profile, company linking (junction table), create/edit forms. After this module, the user can manage contacts and link them to companies.

### Module 5: Lead Import
CSV/Excel upload, column mapping wizard, preview, bulk insert with duplicate detection, import history. After this module, the user can import lead lists.

### Module 6: AI Core — Claude Client & Agent Framework
Claude API client, prompt template system, structured output parser, error handling, retry logic, rate limiting. This is the AI foundation every subsequent agent depends on.

### Module 7: Universal Processor
The heart of Vanessa. Paste textbox, entity matching (find or create company/contact), Call Processing Agent, step-by-step progress display, results review with approve/edit, database writes. After this module, the user can paste QUO output and get structured intelligence.

### Module 8: Email Agent
Post-processing email generation (6 variants), email editor, preview, send via Resend, email history. After this module, processed calls automatically produce follow-up emails.

### Module 9: Sales Coach Agent
Coaching generation from transcripts, radar chart display, dimension breakdown, coaching history, trend tracking. After this module, every processed call gets a coaching report.

### Module 10: Lead Research Agent & Pre-Call Brief
AI research for companies, pre-call brief generation with streaming, brief display card. After this module, the user can research companies and get instant call prep.

### Module 11: Universal Search
Full-text search across companies, contacts, interactions. Search bar in header, dedicated search page with filters, result display with links. After this module, the user can search for anything.

### Module 12: Dashboard & Sales Manager Agent
Dashboard with stats, morning brief generation (manual trigger in Phase 1, cron in Phase 2), action items today, hot leads, recent activity. After this module, the user has a complete daily command center.

---

## 13. UX/UI SPECIFICATION

### 13.1 Design System

**Palette:**
- Background: `#0A0A0F` (near-black with a blue-purple undertone)
- Surface: `#13131A` (cards, panels)
- Surface elevated: `#1C1C26` (dropdowns, modals)
- Border: `#2A2A3A`
- Text primary: `#EEEEF0`
- Text secondary: `#8888A0`
- Accent primary: `#6366F1` (indigo — AI actions, primary buttons)
- Accent secondary: `#22D3EE` (cyan — scores, metrics)
- Fact indicator: `#34D399` (emerald green)
- AI indicator: `#A78BFA` (violet)
- Danger: `#EF4444`
- Warning: `#F59E0B`
- Success: `#10B981`

**Typography:**
- Display: Inter (700, for page titles and hero numbers)
- Body: Inter (400/500, for all content)
- Mono: JetBrains Mono (for DOT numbers, scores, data points)

**Layout:**
- Sidebar: 240px fixed, collapsible to 64px icon-only.
- Content area: max-width 1280px, centered.
- Cards: 1px border, 8px radius, surface background.
- Spacing scale: 4px base (Tailwind default).
- Mobile: sidebar collapses to bottom navigation.

### 13.2 Facts vs. AI Visual Language

Every data point in the UI carries a provenance indicator:

- **Facts** are displayed in standard text with a small emerald `FACT` pill when disambiguation is needed.
- **AI inferences** are displayed with a subtle violet background tint and a small `AI` pill.
- On company and contact profiles, facts and AI sections are physically separated into distinct card groups.
- Scores (opportunity, relationship, recruitment, buying probability) always carry the AI pill and display as ring charts with the violet accent.

### 13.3 Key Screens

**Dashboard:**
Top section: morning brief card (full-width, collapsible). Below: 4 stat cards (calls this week, emails this week, pending follow-ups, overdue items). Below that: two columns — left: today's action items; right: hot leads. Bottom: recent activity feed.

**Universal Processor:**
Full-page layout. Top: large textarea (min 300px height) with paste instruction. Below textarea: two dropdowns (company selector with search, contact selector with search) and a "New Company" / "New Contact" quick-add. Large "Process Call" button. Below: processing progress (8 steps shown sequentially with checkmarks). Results appear in a tabbed layout: CRM Notes | Follow-Up Emails | Coaching | Action Items | Company Updates. Each tab shows results with "Approve" / "Edit" controls.

**Company Profile:**
Two-column layout. Left column (60%): timeline (vertical, chronological, all interactions). Right column (40%): Facts card (company data, DOT, fleet, contacts), AI Insights card (scores, summary, opener, objections), Action Items card, Quick Actions (Research, Pre-Call Brief, New Interaction, Send Email).

**Contact Profile:**
Similar to company but with relationship history across companies. Shows personality insights, communication preferences, and full interaction history regardless of which company the interaction was with.

**Search:**
Prominent search bar (auto-focus). Results grouped by type (Companies, Contacts, Interactions) with relevance indicators. Each result shows title, subtitle, snippet with highlighted match, and a link to the detail page.

---

## 14. ENVIRONMENT VARIABLES

```env
# Supabase
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=

# AI
GEMINI_API_KEY=
GROK_API_KEY=

# Email
RESEND_API_KEY=
RESEND_FROM_EMAIL=vanessa@yourdomain.com

# n8n
N8N_WEBHOOK_SECRET=
N8N_BASE_URL=

# Vercel Cron
CRON_SECRET=

# App
NEXT_PUBLIC_APP_URL=http://localhost:3000
```

---

## 15. DEPLOYMENT

**Frontend (Vercel):**
- Next.js 15 deployed on Vercel.
- Environment variables configured in Vercel dashboard.
- Cron job configured in `vercel.json` for morning brief.
- Edge runtime for latency-sensitive operations.

**Database (Supabase):**
- Supabase project on the Pro plan (for pgvector and row limits).
- Migrations managed via Supabase CLI.
- Backups enabled (Supabase default on Pro).

**Automation (Railway):**
- n8n instance on Railway.
- Connected to Supabase via service role key.
- Workflows triggered by cron schedules and webhooks.

**Email (Resend):**
- Domain verified in Resend.
- Webhook URL configured for tracking.

---

## 16. FUTURE ARCHITECTURE NOTES (Phase 2 & 3)

- **Phase 2**: n8n workflows for automated company change detection (scrape DOT/FMCSA data on schedule), automated daily brief generation, pattern learning pipeline, proposal template system.
- **Phase 3**: `organizations` table, `org_members` table with roles, RLS policy upgrade to org-scoped, Stripe integration for billing, API key generation for external access, Chrome Extension with content scripts for LinkedIn and email platforms, real-time AI sidebar assistant.

---

## 17. ENGINEERING HARDENING ADDENDUM (v1.1.0)

This addendum strengthens the specification above with binding engineering discipline. It changes **how** Vanessa is built. It does not change the vision, the workflow, the roadmap, or the technology stack in Sections 1–16, which remain frozen as approved.

### 17.1 Architectural Discipline

- Existing modules are extended, never redesigned, without explicit approval.
- No functionality is duplicated across modules — a capability lives in exactly one place (e.g. one email-generation code path, called from wherever it's needed).
- One codebase, one design language (Section 13.1 tokens are the only palette/type source — no per-module overrides).
- Composition over duplication: shared logic factored into `src/lib`, shared UI into `src/components/shared`, before a second implementation is written.
- Simplicity over abstraction: no factory/strategy/plugin layers introduced speculatively for needs Phase 1 doesn't have. Abstractions are added when a second concrete case exists, not before.

### 17.2 Workflow-First Reaffirmed

Workflow First, AI Second is non-negotiable at the implementation level: every screen's primary action is a workflow step (log a call, review a company, send a follow-up) that works even if an AI call fails. AI output augments that step in place; it never gates the step behind itself. Where Section 6 describes an agent, the surrounding UI must degrade to a manual path if the agent errors (see 17.7).

### 17.3 Facts vs. AI — Provenance Requirement

Section 3's `ai_*` columns are extended with a uniform provenance contract. Every AI-written column set (on `companies`, `contacts`, `interactions`, and every `ai_*` output table) is accompanied by:

```sql
-- Added to companies, contacts, interactions via migration 00015
ALTER TABLE companies ADD COLUMN ai_confidence_meta jsonb NULL DEFAULT '{}'::jsonb;
ALTER TABLE contacts ADD COLUMN ai_confidence_meta jsonb NULL DEFAULT '{}'::jsonb;
ALTER TABLE interactions ADD COLUMN ai_confidence_meta jsonb NULL DEFAULT '{}'::jsonb;

-- Shape written into ai_confidence_meta by every agent write:
-- {
--   "confidence": 0-100,
--   "prompt_version": "lead-research@1.2.0",
--   "model_version": "claude-sonnet-4-6",
--   "generated_at": "2026-07-20T10:00:00Z"
-- }
```

Rule: **AI writes never overwrite facts.** An agent proposing a change to a factual field (e.g. `fleet_size`) writes it to `ai_company_updates` / `ai_contact_updates` on the `interactions` row as a *proposed* value; it only lands on `companies.fleet_size` when the user approves it in the Universal Processor review step (Module 7). This closes a gap in the original Agent 3 spec, where company/contact updates were described as direct writes — they are now writes-pending-approval. `data_source` on the resulting fact stays `'manual'` (user-approved) or `'quo_transcript'` (extracted-and-approved), never `'ai_inference'` — `ai_inference` is reserved for AI-owned columns only.

Every prompt template (Section 6.3) is versioned as `<agent-name>@<semver>` and that string is what's stored in `prompt_version`. Bumping a prompt's semver is itself a decision-log entry (17.5).

### 17.4 Code Quality Gates (Binding on Every Module)

- Strict TypeScript (`strict: true`, `noUncheckedIndexedAccess: true`). No `any` without a `// SAFETY:` comment explaining why.
- No TODO comments, no placeholder functions, no stub implementations — a module isn't "done" if a path in it is unimplemented. Incomplete work stays out of the delivered module entirely rather than being stubbed in.
- No dead code, no duplicated logic, no unused imports — enforced by ESLint + `tsc --noEmit` as part of self-review (17.6).
- Server Components by default; a file only becomes a Client Component (`'use client'`) when it needs interactivity, browser APIs, or React state/effects.
- Every Server Action validates its input with the corresponding Zod schema from Section 8 before touching the database, and returns the `ActionResult<T>` shape from Section 10.1.

### 17.5 Decision Log

A permanent, append-only decision log is maintained at `/docs/decision-log.md` in the repository (separate from this spec, since it grows continuously). Format per entry:

```
## DL-00X — <short title>
Date: YYYY-MM-DD
Decision: <what was decided>
Reason: <why>
Alternatives considered: <what else was on the table>
Trade-offs: <what we gave up>
Spec version at time of decision: vX.Y.Z
```

Seed entries recorded now:

```
## DL-001 — AI writes are proposals, not direct mutations
Date: 2026-07-20
Decision: Agent 3 (Call Processing) never writes directly to companies/contacts
  fact columns. It writes proposed updates to interactions.ai_company_updates /
  ai_contact_updates. The user approves in the Universal Processor review step,
  and only then are companies/contacts rows updated.
Reason: Section 3 originally implied direct writes ("Writes to: companies
  (updates), contacts (updates)"), which would let an AI hallucination silently
  overwrite a verified fact like fleet_size. Facts vs AI (Section 3, "Never
  mix them") requires a human-in-the-loop gate before AI-derived data becomes fact.
Alternatives considered: (a) direct writes with an audit trail for rollback —
  rejected, rollback-after-the-fact is weaker than approve-before-write for a
  single-user tool where the approval step costs one click; (b) direct writes
  only for fields currently null — rejected, still allows corrupting a field
  the user corrected manually before Vanessa saw it.
Trade-offs: Adds one review step to the Universal Processor flow (Module 7)
  that the original spec's UX section (13.3) described as more automatic.
  Accepted because correctness of the memory outweighs one extra click.
Spec version at time of decision: v1.1.0

## DL-002 — Provenance metadata is uniform across all AI columns
Date: 2026-07-20
Decision: Every AI-inference column group gets a companion ai_confidence_meta
  jsonb column storing confidence, prompt_version, model_version, generated_at.
Reason: Section 6.3 required agents to reason about confidence but Section 3
  had no place to persist it structurally (ai_confidence existed only on
  companies). Coaching, research, and processing outputs needed the same
  traceability for debugging prompt regressions over time.
Alternatives considered: A separate ai_generations audit table keyed by
  (table, row_id, column_group) — rejected for Phase 1 as unnecessary
  normalization; the jsonb column is queryable enough at single-user scale
  and avoids a join on every profile page render.
Trade-offs: Slight denormalization; if Phase 3 needs cross-user prompt
  analytics, a proper ai_generations table becomes worth the migration then.
Spec version at time of decision: v1.1.0
```

### 17.6 Mandatory Self-Review (Runs Before Every Module Is Presented)

Before any module is delivered, it is checked against:

Architecture · Security · Performance · Scalability · Maintainability · UX · Accessibility · Database integrity · API consistency · Future SaaS compatibility.

Issues found are fixed before delivery, not noted for later.

### 17.7 Quality Gates (Definition of Done)

A module is not complete until:

1. Production build succeeds (`next build`) with zero errors.
2. `tsc --noEmit` passes with zero errors.
3. ESLint passes with zero warnings on new code.
4. Layout verified responsive at 360px (mobile), 768px (Chromebook tablet mode), 1024px (Chromebook laptop), 1440px (desktop).
5. Chromebook compatibility: no reliance on features absent from ChromeOS's Chrome build; touch and trackpad both work; no hover-only affordances for primary actions.
6. Database integrity: every new table has RLS, every FK has an index, every migration is additive (see 17.8).
7. API/Server Action consistency: return shape matches `ActionResult<T>` (Section 10.1); errors use the `ErrorCode` union.
8. Security review passed (17.9 checklist).
9. Performance review passed (17.10 checklist).
10. No duplicated logic, no unused code, no dead imports.
11. AI-dependent screens degrade gracefully per 17.2 when the AI call fails (manual path still works).

### 17.8 Database Discipline

- Migrations are never edited or deleted after being applied — a correction is a new migration.
- Every schema change ships as a numbered migration file (continuing the sequence in Section 4's `supabase/migrations/`).
- No destructive migrations against user data (no bare `DROP COLUMN`/`DROP TABLE` on tables that can hold rows — deprecation is `soft`: stop writing to a column, migrate reads, then drop only in a later, explicitly-approved migration).
- RLS remains enabled on every table for the life of the project; a table is never shipped without it.
- Schema stays SaaS-compatible: the `org_id` columns from Section 2.4 are preserved in every new table added by later modules.

### 17.9 Security Review Checklist (Per Module)

- API keys / secrets referenced only in server-only files (`src/lib/ai/*`, `src/lib/supabase/admin.ts`, Server Actions) — never in a file importable by a Client Component.
- Every Server Action re-validates `auth.uid()` server-side; the client-selected `user_id` is never trusted.
- Every input validated with Zod before use (Section 8).
- File uploads (Module 5 onward) restricted by MIME type and size, scanned for type mismatch, stored under a per-user Storage path with RLS-backed bucket policies.
- AI endpoints rate-limited per Section 9.5.
- Logging never includes full transcripts, API keys, or PII in plaintext logs — log IDs and event types, not content.

### 17.10 Performance Review Checklist (Per Module)

- Server Components used for data fetching; Client Components kept to interactive leaves.
- Lists (companies, contacts, interactions, search results) paginated or virtualized past 50 rows.
- Lead Research and Pre-Call Brief results cached (`ai_last_researched_at` / brief cache) so re-opening a company doesn't re-trigger a paid AI call within a short window; a manual "Refresh" action forces a new call.
- AI calls that aren't on the critical path (coaching, pattern intelligence) run as background/fire-and-forget from the Universal Processor rather than blocking the user's next action.
- Chromebook-class hardware target: avoid heavy client-side bundles; charts (coaching radar) lazy-loaded on the coaching route only.

### 17.11 UX Reaffirmed

Every screen has exactly one primary action (Section 13.3's layouts already follow this — this is now a binding rule for every future screen, not just the ones specified). Facts and AI Insights stay visually distinct per 13.2 on every new surface. Relationship memory (the timeline) stays visible or one click away from any company/contact/interaction view — never buried under a settings-style tab.

### 17.12 Implementation Delivery Order (Binding From This Point Forward)

Every module from Module 1 onward is delivered in this order: Functional Specification → UX/UI Specification → Database Changes → API Contracts → TypeScript Interfaces → Folder Structure → Server Actions → Components → Validation → Security Review → Performance Review → Testing Strategy → Self-Review → Fix Issues → Final Delivery (working code).

### 17.13 Contradiction Check Against Sections 1–16

One contradiction was found and is resolved here, not by editing Section 6:

- **Section 6.2, Agent 3** said Call Processing "Writes to: `interactions`, `action_items`, `companies` (updates), `contacts` (updates)" — implying direct writes to fact tables. This conflicts with Section 3's "Never mix them" / facts-vs-AI separation. **Resolved by DL-001**: Agent 3 still writes `interactions` and `action_items` directly (those are the interaction's own record and are correctly owned by the AI-assisted workflow step), but company/contact fact updates are proposals requiring approval, as implemented in Module 7.

No other contradictions were found. Sections 1–16 stand as written, read together with this addendum.

---

## 18. THE UNIVERSAL PROCESSING CONTRACT — SMART ENTITY RESOLUTION (v1.2.0 addendum)

Module 7 (Universal Processor) is already delivered, implementing the
canonical 8-stage technical pipeline documented in Architecture.md
Section 5 and Decision Log DL-013 (Validate Input → Context Builder →
AI Execution → Validation → Database Update → Deliverables → Audit →
Completion). That pipeline's Stage 1 currently requires `company_id`
(and optionally `contact_id`) as pre-supplied input — the user selects
the company from a dropdown before processing.

This section adds a new **Stage 0 — Smart Entity Resolution** that runs
immediately before that existing Stage 1, so the processor can identify
which company/contact the ingested content is about directly from the
content itself, falling back to asking the user only when confidence is
genuinely low. It does not change Stages 1–8, which remain correct and
unmodified — Stage 0 simply becomes the (also optional) source of the
`company_id`/`contact_id` that Stage 1 already expects, alongside the
existing "user already selected it" path. Per Section 18.7, this Stage 0
pipeline is designed so every future ingestion source (email, meeting
notes, voice transcripts, WhatsApp, LinkedIn, support tickets, uploaded
documents) reuses it unchanged — only the ingestion source changes;
entity resolution does not.

### 18.1 Stage 0a — Match Company

Run in priority order, cheapest and most reliable signal first:

1. **Phone number** — exact match against `companies.phone`, normalized
   (strip formatting) before comparison.
2. **DOT number** — exact match against `companies.dot_number`, the
   single most reliable identifier when present.
3. **Company name** — exact (case-insensitive) match, then fuzzy match
   via `pg_trgm` similarity (Module 2's `idx_companies_name_trgm`).
4. **Email domain** — if an email address is present in the source
   content, match its domain against any contact's or company's known
   email domain for that user.
5. **AI fuzzy matching** — only when signals 1–4 produce no high-
   confidence match: an AI call (registered in Module 6's prompt
   registry as `entity-resolution@1.0.0`) evaluates ambiguous or
   partial signals (e.g. a company mentioned by a nickname, a misspelled
   name) against the candidate list Postgres's fuzzy search already
   narrowed down — the AI is a disambiguator over a pre-filtered
   candidate set, never a full-database semantic search.

**Confidence thresholds**: a match at signal 1 or 2 (phone/DOT) is
always high-confidence (auto-select) if it resolves to exactly one
company. A name match is high-confidence only above a similarity
threshold (0.6 on `pg_trgm`'s 0–1 scale) AND resolving to exactly one
candidate; below that, or with multiple candidates, it's presented to
the user as choices, never silently guessed. **A company is never
silently created as a duplicate** — if every signal comes back empty,
the user is offered "create new company," never an automatic silent
creation.

### 18.2 Stage 0b — Match Contact

Once a company is resolved (or the user has confirmed one), match a
contact against that company's contacts (and, per Module 4's
`contact_companies` history, against the user's full contact list, since
a contact may be reachable through their history even if their current
company changed): name, email, phone, role/title/department. Same
confidence discipline as Stage 1 — high-confidence single match
auto-links; anything else is presented for confirmation or "create new
contact." A contact is never silently created as a duplicate, same rule
as companies.

### 18.3 Stage 0c — Detect New Information (elaborates the existing Stage 3a/Stage 5 proposal flow)

The Call Processing Agent (Section 6.2 Agent 3) extracts candidate
factual updates: fleet size, hiring status, recruiting method, decision
maker identity, pain points, current recruiter, follow-up dates, hiring
urgency, business expansion signals. Per DL-001 (already binding, not
new): **AI never overwrites existing factual data automatically.**
Every proposed factual change is staged as a proposal
(`interactions.ai_company_updates` / `ai_contact_updates`) for the
Stage 6 review screen. AI-owned inference columns (scores, sentiment,
summaries) may update immediately on write, since those are already
understood by the whole system to be AI-owned, not facts (Section 3's
Facts vs AI separation) — this addendum does not change that boundary,
it only makes explicit that "new information detected in a transcript"
about a *fact* column follows the proposal path, never a direct write.

### 18.4 Timeline Intelligence (elaborates the existing Stage 5 interactions write)

Every processed interaction produces one timeline entry
(`interactions` row) carrying: call date, summary, key discussion
points, promises made, objections, buying signals, action items,
follow-up date, sentiment, confidence, and relationship impact. This is
what Module 2's `interactions` table and Section 6.2 Agent 3 already
specify — this addendum adds "relationship impact" as an explicit,
named output (previously implicit in the relationship-score
recalculation Agent 5 already performs) so it appears in Stage 6's
review screen as its own labeled section, not buried inside the AI
summary text.

### 18.5 Relationship Intelligence (elaborates the existing Stage 3b agent)

Recalculating `ai_relationship_score` (Agent 5, deterministic — Section
6.2, `docs/AI-Agents.md`) is extended to also track: communication
frequency, trust level, responsiveness, buying intent, decision-maker
confidence, and Next Best Action, all as part of the same deterministic,
auditable scoring function — not a second AI call. **Previous values are
never destroyed.** This requires a new schema element: a relationship
score history record per recalculation, not just the latest value
overwriting `companies.ai_relationship_score` in place. Implemented as
an additive table in Module 7's own migration (schema change, within
Module 7's scope, not a retrofit onto Module 2). See
`docs/module-7-delivery.md` for the exact migration once Module 7 ships.

### 18.6 User Confirmation (elaborates the existing Stage 6 deliverables review)

Before any factual write lands, the user sees one review screen showing,
side by side: existing facts vs. proposed facts (diffed, not just
listed), AI insights (clearly marked, per Section 13.2), relationship
changes (score deltas, with the previous value visible per 18.5's
history requirement), the generated timeline entry, and any generated
deliverables (follow-up emails, coaching). The user approves, rejects,
or edits each proposed factual change individually — approval is never
all-or-nothing at the screen level, matching the per-field granularity
Section 3's Facts vs AI rule implies.

### 18.7 Future Ingestion Compatibility

This pipeline (Stages 1–6) is the **Universal Processing Contract**: a
fixed sequence of (resolve company → resolve contact → detect proposed
facts → build timeline entry → recalculate relationship → present for
confirmation) that is identical regardless of what's being ingested. A
future ingestion source — email, meeting notes, voice transcript,
WhatsApp, LinkedIn, support ticket, uploaded document — plugs in at the
very front: it only needs to produce the same "raw content + optional
structured hints (phone/email/name if the source has them natively,
e.g. an email's From header)" shape that QUO transcripts already
produce for Stage 1. No future ingestion module is permitted to bypass
Stages 1–6 or implement its own parallel entity-resolution logic
(Development-Guide.md's "prefer composition over duplication," applied
here as a permanent architectural constraint, not just a style
preference).

### 18.8 Contradiction Check

No contradictions found against Sections 1–17. This addendum is a
detailed elaboration of what Section 6.2 Agent 3 and Architecture.md
Section 5 already specified at a higher level — it narrows
implementation choices (match priority order, confidence thresholds,
the never-silently-duplicate rule) as a new Stage 0 running before
Module 7's already-delivered Stage 1, without altering Stages 1–8's
existing, verified behavior. Module 7's current implementation requires
`company_id` as caller-supplied input; Stage 0 becomes an additional,
optional way to supply it (via resolution) rather than the only way —
existing callers that already pass `company_id` explicitly continue to
work unchanged.

---

## END OF MASTER SPECIFICATION (v1.2.0 — Frozen)

This document, together with Sections 17 and 18, is the single source
of truth. Every module implementation references it for schema, types,
folder structure, and architectural decisions. No module deviates from
this plan without a new Decision Log entry.

Architecture frozen. Section 18 (Smart Entity Resolution) extends the
already-delivered **Module 7 — Universal Processor** with Stage 0.
