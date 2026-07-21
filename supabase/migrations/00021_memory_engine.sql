-- Module 10 — Migration 00021
-- Relationship Intelligence & Memory Engine (DL-021). Two additive
-- tables closing the two genuine gaps DL-021 found: promises have no
-- individual identity/status today, and company/contact fact changes
-- are silently overwritten rather than preserved.

-- ── promises ──────────────────────────────────────────────────────
-- One row per promise/commitment, sourced from the same AI-returned
-- ai_promises_made/ai_promises_received arrays Stage 5 of the
-- Universal Processor already writes to the interaction row (this
-- table doesn't change what the AI extracts — it gives each extracted
-- promise individual identity and a trackable status).
CREATE TABLE promises (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  org_id          uuid NULL,

  company_id      uuid NULL REFERENCES companies(id) ON DELETE SET NULL,
  contact_id      uuid NULL REFERENCES contacts(id) ON DELETE SET NULL,
  interaction_id  uuid NOT NULL REFERENCES interactions(id) ON DELETE CASCADE,

  direction       text NOT NULL, -- 'made' (we promised) | 'received' (they promised)
  text            text NOT NULL,
  status          text NOT NULL DEFAULT 'outstanding',
  due_date        date NULL,
  fulfilled_at    timestamptz NULL,

  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT chk_promises_direction CHECK (direction IN ('made', 'received')),
  CONSTRAINT chk_promises_status CHECK (status IN ('outstanding', 'fulfilled', 'broken', 'cancelled'))
);

CREATE INDEX idx_promises_user ON promises(user_id, status);
CREATE INDEX idx_promises_company ON promises(company_id) WHERE company_id IS NOT NULL;
CREATE INDEX idx_promises_contact ON promises(contact_id) WHERE contact_id IS NOT NULL;
CREATE INDEX idx_promises_interaction ON promises(interaction_id);
CREATE INDEX idx_promises_outstanding_due ON promises(user_id, due_date)
  WHERE status = 'outstanding' AND due_date IS NOT NULL;

CREATE TRIGGER trg_promises_updated_at
  BEFORE UPDATE ON promises
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- ── fact_change_log ───────────────────────────────────────────────
-- Written immediately before approveCompanyUpdates/approveContactUpdates'
-- existing UPDATE (DL-021) — captures the value a fact changed FROM,
-- since the live company/contact column only ever holds the current
-- value. Append-only: no Server Action in this module issues an
-- UPDATE or DELETE against this table.
CREATE TABLE fact_change_log (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  org_id          uuid NULL,

  company_id      uuid NULL REFERENCES companies(id) ON DELETE CASCADE,
  contact_id      uuid NULL REFERENCES contacts(id) ON DELETE CASCADE,
  source_interaction_id uuid NULL REFERENCES interactions(id) ON DELETE SET NULL,

  field_name      text NOT NULL,
  old_value       text NULL,
  new_value       text NULL,
  changed_at      timestamptz NOT NULL DEFAULT now(),

  created_at      timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT chk_fact_change_log_target CHECK (
    company_id IS NOT NULL OR contact_id IS NOT NULL
  )
);

CREATE INDEX idx_fact_change_log_company ON fact_change_log(company_id, changed_at DESC)
  WHERE company_id IS NOT NULL;
CREATE INDEX idx_fact_change_log_contact ON fact_change_log(contact_id, changed_at DESC)
  WHERE contact_id IS NOT NULL;
CREATE INDEX idx_fact_change_log_user ON fact_change_log(user_id);
CREATE INDEX idx_fact_change_log_field ON fact_change_log(user_id, field_name);

-- ── RLS ───────────────────────────────────────────────────────────
ALTER TABLE promises ENABLE ROW LEVEL SECURITY;
ALTER TABLE promises FORCE ROW LEVEL SECURITY;
CREATE POLICY "Users see own promises" ON promises
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

ALTER TABLE fact_change_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE fact_change_log FORCE ROW LEVEL SECURITY;
CREATE POLICY "Users see own fact_change_log" ON fact_change_log
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
