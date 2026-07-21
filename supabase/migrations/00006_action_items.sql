-- Module 2 — Migration 00006
-- action_items table (Master Spec Section 3.2).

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
  priority        smallint NOT NULL DEFAULT 3 CHECK (priority BETWEEN 1 AND 5),
  action_type     text NULL,

  source          data_source NOT NULL DEFAULT 'manual',
  completed_at    timestamptz NULL,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now(),

  -- Section 3.2 documents this as one of: follow_up_call, send_email,
  -- send_proposal, linkedin, research, other. Enforced here (DL-004)
  -- rather than left as free text, so a typo can't silently create an
  -- action_type the UI's filters don't recognize.
  CONSTRAINT chk_action_items_type CHECK (
    action_type IS NULL OR action_type IN (
      'follow_up_call', 'send_email', 'send_proposal', 'linkedin', 'research', 'other'
    )
  )
);

CREATE INDEX idx_action_items_user_due ON action_items(user_id, status, due_date);
CREATE INDEX idx_action_items_company ON action_items(company_id);
CREATE INDEX idx_action_items_interaction ON action_items(interaction_id);
CREATE INDEX idx_action_items_contact ON action_items(contact_id);

CREATE TRIGGER trg_action_items_updated_at
  BEFORE UPDATE ON action_items
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();
