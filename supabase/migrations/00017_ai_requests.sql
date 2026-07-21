-- Module 6 — Migration 00017
-- AI audit trail + token/cost tracking (DL-012). One row per AI API
-- call, regardless of which agent made it. This is the single source
-- of truth for "what did the AI do, when, how much did it cost, and
-- did the output validate" — consumed by the dashboard (Module 12) for
-- cost analytics and by the AI Core's own retry/rate-limit logic for
-- tracking concurrent calls.

CREATE TABLE ai_requests (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  org_id          uuid NULL, -- Phase 3

  -- WHAT
  agent           text NOT NULL, -- e.g. 'lead-research', 'call-processing'
  prompt_version  text NOT NULL, -- e.g. 'call-processing@1.0.0'
  model           text NOT NULL, -- e.g. 'claude-sonnet-4-6'
  provider        text NOT NULL DEFAULT 'anthropic', -- 'anthropic' | 'grok'

  -- CONTEXT
  input_hash      text NULL, -- SHA-256 of the input context (not the full content)
  output_hash     text NULL, -- SHA-256 of the raw response
  temperature     real NULL,

  -- TOKENS & COST
  prompt_tokens   integer NULL,
  completion_tokens integer NULL,
  total_tokens    integer NULL,
  estimated_cost_usd real NULL, -- fractional cents, e.g. 0.0042

  -- TIMING
  execution_ms    integer NULL,
  started_at      timestamptz NOT NULL DEFAULT now(),
  completed_at    timestamptz NULL,

  -- RESULT
  status          text NOT NULL DEFAULT 'pending', -- 'pending','success','validation_error','api_error','timeout','rate_limited'
  retry_count     smallint NOT NULL DEFAULT 0,
  validation_ok   boolean NULL,
  error_message   text NULL,

  -- REFS (optional — link to the entity this call was about)
  company_id      uuid NULL REFERENCES companies(id) ON DELETE SET NULL,
  contact_id      uuid NULL REFERENCES contacts(id) ON DELETE SET NULL,
  interaction_id  uuid NULL REFERENCES interactions(id) ON DELETE SET NULL,

  created_at      timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT chk_ai_requests_status CHECK (
    status IN ('pending', 'success', 'validation_error', 'api_error', 'timeout', 'rate_limited')
  ),
  CONSTRAINT chk_ai_requests_provider CHECK (
    provider IN ('anthropic', 'grok')
  )
);

CREATE INDEX idx_ai_requests_user ON ai_requests(user_id, created_at DESC);
CREATE INDEX idx_ai_requests_agent ON ai_requests(user_id, agent);
CREATE INDEX idx_ai_requests_status ON ai_requests(status) WHERE status != 'success';
CREATE INDEX idx_ai_requests_company ON ai_requests(company_id) WHERE company_id IS NOT NULL;
CREATE INDEX idx_ai_requests_interaction ON ai_requests(interaction_id) WHERE interaction_id IS NOT NULL;

ALTER TABLE ai_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE ai_requests FORCE ROW LEVEL SECURITY;

CREATE POLICY "Users see own ai_requests"
  ON ai_requests FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
