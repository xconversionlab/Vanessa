-- Module 8 — Migration 00019
-- Extends the existing emails table (Module 2) rather than creating a
-- parallel email database (DL-015). Adds email_templates, email_queue,
-- email_events — the minimum three tables needed beyond what already
-- exists. email_attachments deliberately NOT created (DL-015, DL-010's
-- unverified-Storage reasoning still holds).

-- ── Extend emails (additive only — no existing column touched) ──────
ALTER TABLE emails ADD COLUMN status text NOT NULL DEFAULT 'draft';
ALTER TABLE emails ADD COLUMN from_email text NULL;
ALTER TABLE emails ADD COLUMN cc text[] NULL DEFAULT '{}';
ALTER TABLE emails ADD COLUMN bcc text[] NULL DEFAULT '{}';
ALTER TABLE emails ADD COLUMN thread_id uuid NULL;
ALTER TABLE emails ADD COLUMN template_id uuid NULL; -- FK added after email_templates exists
ALTER TABLE emails ADD COLUMN scheduled_at timestamptz NULL;
ALTER TABLE emails ADD COLUMN idempotency_key text NULL;
ALTER TABLE emails ADD COLUMN retry_count smallint NOT NULL DEFAULT 0;
ALTER TABLE emails ADD COLUMN last_error text NULL;
ALTER TABLE emails ADD COLUMN provider text NOT NULL DEFAULT 'resend';
ALTER TABLE emails ADD COLUMN provider_message_id text NULL;
ALTER TABLE emails ADD COLUMN bounced_at timestamptz NULL;
ALTER TABLE emails ADD COLUMN complained_at timestamptz NULL;
ALTER TABLE emails ADD COLUMN replied_at timestamptz NULL;
ALTER TABLE emails ADD COLUMN unsubscribed_at timestamptz NULL;
ALTER TABLE emails ADD COLUMN deferred_at timestamptz NULL;
ALTER TABLE emails ADD COLUMN delivered_at timestamptz NULL;
ALTER TABLE emails ADD COLUMN ai_generated boolean NOT NULL DEFAULT false;
ALTER TABLE emails ADD COLUMN ai_email_type text NULL;

-- DL-002's uniform provenance pattern (companies/contacts/interactions,
-- migration 00015) extended to emails for the first time — Module 8 is
-- the first module to write AI-generated content into this table.
ALTER TABLE emails ADD COLUMN ai_confidence_meta jsonb NULL DEFAULT '{}'::jsonb;
ALTER TABLE emails ADD CONSTRAINT chk_emails_ai_meta_shape CHECK (
  ai_confidence_meta = '{}'::jsonb OR (
    ai_confidence_meta ? 'confidence' AND
    ai_confidence_meta ? 'prompt_version' AND
    ai_confidence_meta ? 'model_version' AND
    ai_confidence_meta ? 'generated_at'
  )
);

-- Gap closed (DL-015): every other production table has updated_at;
-- emails was missing it. Additive, not a refactor of existing behavior.
ALTER TABLE emails ADD COLUMN updated_at timestamptz NOT NULL DEFAULT now();
CREATE TRIGGER trg_emails_updated_at
  BEFORE UPDATE ON emails
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

ALTER TABLE emails ADD CONSTRAINT chk_emails_status CHECK (
  status IN ('draft', 'queued', 'sending', 'sent', 'delivered', 'opened',
             'clicked', 'bounced', 'complained', 'failed', 'cancelled')
);
ALTER TABLE emails ADD CONSTRAINT chk_emails_provider CHECK (
  provider IN ('resend', 'ses', 'postmark', 'sendgrid')
);
ALTER TABLE emails ADD CONSTRAINT chk_emails_ai_type CHECK (
  ai_email_type IS NULL OR ai_email_type IN (
    'introduction', 'follow_up', 'meeting_request', 'thank_you',
    'cold_outreach', 'relationship_follow_up', 'recruiting',
    'proposal_follow_up', 're_engagement', 'custom'
  )
);
CREATE UNIQUE INDEX idx_emails_idempotency ON emails(idempotency_key)
  WHERE idempotency_key IS NOT NULL;
CREATE INDEX idx_emails_status ON emails(user_id, status);
CREATE INDEX idx_emails_thread ON emails(thread_id) WHERE thread_id IS NOT NULL;
CREATE INDEX idx_emails_scheduled ON emails(scheduled_at) WHERE scheduled_at IS NOT NULL;
CREATE INDEX idx_emails_provider_message ON emails(provider_message_id)
  WHERE provider_message_id IS NOT NULL;
CREATE INDEX idx_emails_sent_at ON emails(user_id, sent_at DESC) WHERE sent_at IS NOT NULL;

-- ── email_templates ──────────────────────────────────────────────
CREATE TABLE email_templates (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  org_id          uuid NULL,

  name            text NOT NULL,
  category        text NULL, -- 'introduction' | 'follow_up' | ... (same set as ai_email_type, freeform for custom)
  folder          text NULL,
  subject         text NOT NULL,
  body            text NOT NULL,
  variables       jsonb NOT NULL DEFAULT '[]'::jsonb, -- detected {{variable}} tokens
  is_favorite     boolean NOT NULL DEFAULT false,
  version         integer NOT NULL DEFAULT 1,
  parent_template_id uuid NULL REFERENCES email_templates(id) ON DELETE SET NULL, -- version history chain
  is_active       boolean NOT NULL DEFAULT true, -- soft delete, DL-006 pattern

  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_email_templates_user ON email_templates(user_id, is_active);
CREATE INDEX idx_email_templates_category ON email_templates(user_id, category) WHERE category IS NOT NULL;
CREATE INDEX idx_email_templates_folder ON email_templates(user_id, folder) WHERE folder IS NOT NULL;
CREATE INDEX idx_email_templates_favorite ON email_templates(user_id) WHERE is_favorite = true;

CREATE TRIGGER trg_email_templates_updated_at
  BEFORE UPDATE ON email_templates
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

ALTER TABLE emails ADD CONSTRAINT emails_template_id_fkey
  FOREIGN KEY (template_id) REFERENCES email_templates(id) ON DELETE SET NULL;
CREATE INDEX idx_emails_template ON emails(template_id) WHERE template_id IS NOT NULL;

-- ── email_queue ───────────────────────────────────────────────────
-- Resumable, crash-safe. A row here survives a server restart — the
-- queue processor claims pending rows atomically and nothing is lost
-- if the process dies mid-send (Universal Processing Contract's
-- "nothing should be lost" principle, applied to this pipeline too).
CREATE TABLE email_queue (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  org_id          uuid NULL,
  email_id        uuid NOT NULL REFERENCES emails(id) ON DELETE CASCADE,

  status          text NOT NULL DEFAULT 'pending',
  attempts        smallint NOT NULL DEFAULT 0,
  max_attempts    smallint NOT NULL DEFAULT 5,
  next_attempt_at timestamptz NOT NULL DEFAULT now(),
  last_error      text NULL,
  idempotency_key text NOT NULL,

  claimed_at      timestamptz NULL, -- set atomically on claim, cleared on completion/failure
  claimed_by      text NULL,        -- worker instance identifier, for observability

  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT chk_email_queue_status CHECK (
    status IN ('pending', 'processing', 'sent', 'failed', 'dead_letter', 'cancelled')
  )
);

CREATE UNIQUE INDEX idx_email_queue_idempotency ON email_queue(idempotency_key);
CREATE INDEX idx_email_queue_claim ON email_queue(status, next_attempt_at)
  WHERE status = 'pending';
CREATE INDEX idx_email_queue_user ON email_queue(user_id);
CREATE INDEX idx_email_queue_email ON email_queue(email_id);

CREATE TRIGGER trg_email_queue_updated_at
  BEFORE UPDATE ON email_queue
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- ── email_events ──────────────────────────────────────────────────
-- Append-only webhook audit trail (DL-015: granular event history
-- lives here, not as N interactions rows per email).
CREATE TABLE email_events (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  org_id          uuid NULL,
  email_id        uuid NOT NULL REFERENCES emails(id) ON DELETE CASCADE,

  event_type      text NOT NULL,
  provider        text NOT NULL DEFAULT 'resend',
  raw_payload     jsonb NOT NULL DEFAULT '{}'::jsonb,
  occurred_at     timestamptz NOT NULL DEFAULT now(),

  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT chk_email_events_type CHECK (
    event_type IN ('sent', 'delivered', 'opened', 'clicked', 'bounced',
                    'complained', 'deferred', 'spam', 'replied', 'unsubscribed')
  )
);

CREATE INDEX idx_email_events_email ON email_events(email_id, occurred_at DESC);
CREATE INDEX idx_email_events_user ON email_events(user_id);
CREATE INDEX idx_email_events_type ON email_events(user_id, event_type);

CREATE TRIGGER trg_email_events_updated_at
  BEFORE UPDATE ON email_events
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- ── RLS ───────────────────────────────────────────────────────────
ALTER TABLE email_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE email_templates FORCE ROW LEVEL SECURITY;
CREATE POLICY "Users see own email_templates" ON email_templates
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

ALTER TABLE email_queue ENABLE ROW LEVEL SECURITY;
ALTER TABLE email_queue FORCE ROW LEVEL SECURITY;
CREATE POLICY "Users see own email_queue" ON email_queue
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

ALTER TABLE email_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE email_events FORCE ROW LEVEL SECURITY;
CREATE POLICY "Users see own email_events" ON email_events
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- ── Daily sending limit support function ─────────────────────────
-- Counts today's sends for a user — queried before dequeuing so the
-- rate limit is enforced at the point of actual send, not just at
-- generation time (DL-015 security review).
CREATE OR REPLACE FUNCTION count_emails_sent_today(check_user_id uuid)
RETURNS integer
LANGUAGE sql STABLE
AS $$
  SELECT count(*)::integer FROM emails
  WHERE user_id = check_user_id
    AND sent_at IS NOT NULL
    AND sent_at >= date_trunc('day', now());
$$;
