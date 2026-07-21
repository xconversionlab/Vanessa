-- Module 2 — Migration 00011
-- lead_imports table (Master Spec Section 3.2).

CREATE TABLE lead_imports (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,

  file_name       text NOT NULL,
  file_path       text NULL,
  total_rows      integer NOT NULL DEFAULT 0,
  imported_count  integer NOT NULL DEFAULT 0,
  skipped_count   integer NOT NULL DEFAULT 0,
  error_count     integer NOT NULL DEFAULT 0,
  errors          jsonb NULL DEFAULT '[]'::jsonb,
  column_mapping  jsonb NULL DEFAULT '{}'::jsonb,
  status          text NOT NULL DEFAULT 'pending',

  created_at      timestamptz NOT NULL DEFAULT now(),
  completed_at    timestamptz NULL,

  CONSTRAINT chk_lead_imports_status CHECK (
    status IN ('pending', 'processing', 'completed', 'failed')
  )
);

CREATE INDEX idx_lead_imports_user ON lead_imports(user_id, created_at DESC);
