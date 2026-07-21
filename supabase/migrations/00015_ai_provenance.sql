-- Module 2 — Migration 00015
-- Implements Decision Log DL-002 (recorded in Module 1): every AI-inference
-- column group gets a companion ai_confidence_meta jsonb column storing
-- { confidence, prompt_version, model_version, generated_at }. This was
-- deferred to its own migration rather than folded into 00003/00004/00005
-- so the base entity tables (companies/contacts/interactions) match
-- Section 3.2 exactly, and this addendum-driven addition is independently
-- reviewable and revertible.

ALTER TABLE companies ADD COLUMN ai_confidence_meta jsonb NULL DEFAULT '{}'::jsonb;
ALTER TABLE contacts ADD COLUMN ai_confidence_meta jsonb NULL DEFAULT '{}'::jsonb;
ALTER TABLE interactions ADD COLUMN ai_confidence_meta jsonb NULL DEFAULT '{}'::jsonb;

-- Lightweight shape guard: reject writes that don't at least look like the
-- documented provenance envelope. Not a full JSON Schema validator (Postgres
-- doesn't have one built in), but catches the common mistake of an agent
-- writing an unstructured blob instead of the four documented keys.
ALTER TABLE companies ADD CONSTRAINT chk_companies_ai_meta_shape CHECK (
  ai_confidence_meta = '{}'::jsonb OR (
    ai_confidence_meta ? 'confidence' AND
    ai_confidence_meta ? 'prompt_version' AND
    ai_confidence_meta ? 'model_version' AND
    ai_confidence_meta ? 'generated_at'
  )
);
ALTER TABLE contacts ADD CONSTRAINT chk_contacts_ai_meta_shape CHECK (
  ai_confidence_meta = '{}'::jsonb OR (
    ai_confidence_meta ? 'confidence' AND
    ai_confidence_meta ? 'prompt_version' AND
    ai_confidence_meta ? 'model_version' AND
    ai_confidence_meta ? 'generated_at'
  )
);
ALTER TABLE interactions ADD CONSTRAINT chk_interactions_ai_meta_shape CHECK (
  ai_confidence_meta = '{}'::jsonb OR (
    ai_confidence_meta ? 'confidence' AND
    ai_confidence_meta ? 'prompt_version' AND
    ai_confidence_meta ? 'model_version' AND
    ai_confidence_meta ? 'generated_at'
  )
);
