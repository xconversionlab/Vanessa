-- Migration 00024 — API role grants
-- Tables are protected by the ownership RLS policies from migrations 00014+
-- but the PostgREST roles also need SQL privileges before RLS policies run.
-- Grant CRUD only to authenticated and the server-only service_role; anon
-- deliberately receives no table access.

GRANT USAGE ON SCHEMA public TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public
  TO authenticated, service_role;

GRANT USAGE ON SCHEMA embeddings TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA embeddings
  TO authenticated, service_role;

-- Preserve the same least-privilege model for future tables created by
-- the postgres migration owner.
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO authenticated, service_role;

ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA embeddings
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO authenticated, service_role;
