-- Module 2 — Migration 00007
-- emails table (Master Spec Section 3.2).

CREATE TABLE emails (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  org_id          uuid NULL,

  interaction_id  uuid NULL REFERENCES interactions(id) ON DELETE SET NULL,
  company_id      uuid NULL REFERENCES companies(id) ON DELETE SET NULL,
  contact_id      uuid NULL REFERENCES contacts(id) ON DELETE SET NULL,

  variant         text NOT NULL,
  subject         text NULL,
  body            text NOT NULL,
  to_email        text NULL,
  to_name         text NULL,

  is_sent         boolean NOT NULL DEFAULT false,
  sent_at         timestamptz NULL,
  resend_id       text NULL,
  opened_at       timestamptz NULL,
  clicked_at      timestamptz NULL,

  created_at      timestamptz NOT NULL DEFAULT now(),

  -- Section 6.2 Agent 4 documents exactly these six variants.
  CONSTRAINT chk_emails_variant CHECK (
    variant IN ('professional', 'friendly', 'executive', 'linkedin', 'sms', 'proposal')
  )
);

CREATE INDEX idx_emails_user ON emails(user_id);
CREATE INDEX idx_emails_company ON emails(company_id);
CREATE INDEX idx_emails_interaction ON emails(interaction_id);
CREATE INDEX idx_emails_contact ON emails(contact_id);
