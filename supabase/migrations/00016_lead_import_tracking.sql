-- Module 5 — Migration 00016
-- Additive schema for Lead Import (Master Spec Section 12's Module 5).
-- Per DL-010: parsed CSV rows are stored directly on lead_imports rather
-- than in Supabase Storage, keeping the whole feature inside
-- infrastructure this project can verify RLS against live. Company
-- traceability back to its originating import supports both audit
-- logging and "rollback an import" (soft-deleting the companies it created).

ALTER TABLE lead_imports ADD COLUMN parsed_rows jsonb NULL;
ALTER TABLE lead_imports ADD COLUMN file_hash text NULL;

ALTER TABLE companies ADD COLUMN lead_import_id uuid NULL
  REFERENCES lead_imports(id) ON DELETE SET NULL;

CREATE INDEX idx_companies_lead_import ON companies(lead_import_id)
  WHERE lead_import_id IS NOT NULL;

CREATE INDEX idx_lead_imports_file_hash ON lead_imports(user_id, file_hash)
  WHERE file_hash IS NOT NULL;
