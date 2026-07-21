-- Module 6 / DL-031 — Migration 00023
-- Gemini transport migration: admit 'google' as an AI provider.
--
-- WHY THIS MIGRATION IS NOT OPTIONAL:
-- ai_requests.provider carries a CHECK constraint pinning it to
-- ('anthropic', 'grok') (migration 00017). After the transport layer
-- moved to Gemini, agent.ts writes provider = 'google' on every audit
-- record. writeAuditRecord() swallows insert failures by design
-- ("best-effort — audit failure never blocks the agent result"), so
-- without this migration the failure mode is SILENT: every AI call
-- still succeeds and returns normally, while every audit row is
-- rejected and discarded — permanently emptying the cost, token,
-- latency, and error-status trail with no error surfaced anywhere.
-- TypeScript, ESLint, and `next build` all pass clean in that state.
--
-- 'anthropic' and 'grok' are retained: ai_requests is an append-only
-- audit trail and pre-migration rows must remain valid and
-- interpretable (same "never overwrite history" rule as
-- fact_change_log and interactions).

ALTER TABLE ai_requests DROP CONSTRAINT chk_ai_requests_provider;

ALTER TABLE ai_requests ADD CONSTRAINT chk_ai_requests_provider CHECK (
  provider IN ('google', 'anthropic', 'grok')
);

-- The column default still read 'anthropic'; every write from agent.ts
-- sets provider explicitly, so this is defence-in-depth rather than a
-- behavioural change — but a default that names the wrong vendor is a
-- trap for the next person reading the schema.
ALTER TABLE ai_requests ALTER COLUMN provider SET DEFAULT 'google';

COMMENT ON COLUMN ai_requests.provider IS
  'Model provider for this call: google (current), anthropic/grok (historical).';
