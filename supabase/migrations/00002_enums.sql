-- Module 2 — Migration 00002
-- Enums (Master Spec Section 3.1, verbatim).

CREATE TYPE company_type AS ENUM (
  'amazon_dsp',
  'amazon_freight',
  'fedex_linehaul',
  'fedex_pickup_delivery',
  'other'
);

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

CREATE TYPE channel AS ENUM (
  'call',
  'email',
  'linkedin',
  'sms',
  'meeting',
  'proposal',
  'note'
);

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

CREATE TYPE data_source AS ENUM (
  'manual',
  'import',
  'quo_transcript',
  'ai_research',
  'ai_inference',
  'n8n_automation',
  'api'
);

CREATE TYPE action_status AS ENUM (
  'pending',
  'completed',
  'overdue',
  'cancelled'
);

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
