-- Module 2 — Migration 00001
-- Required extensions. Run once per Supabase project. All are available
-- on Supabase's managed Postgres by default or via the Dashboard's
-- Database > Extensions panel.

CREATE EXTENSION IF NOT EXISTS pgcrypto;   -- gen_random_uuid()
CREATE EXTENSION IF NOT EXISTS pg_trgm;    -- fuzzy name search (Section 3.2 idx_companies_name_trgm)
CREATE EXTENSION IF NOT EXISTS vector;     -- pgvector, for embeddings.* (Section 3.2)
-- pg_cron is enabled at the project level in Supabase's Dashboard, not via
-- CREATE EXTENSION in a migration (it requires superuser and is scoped to
-- the `postgres` database's cron schema by the platform). Documented here,
-- not executed here — Phase 2's scheduled jobs depend on it being enabled
-- before those migrations ship.
