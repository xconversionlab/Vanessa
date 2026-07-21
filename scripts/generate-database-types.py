#!/usr/bin/env python3
"""
Regenerates src/types/database.ts from a live, migration-verified
Postgres schema.

WHY THIS SCRIPT EXISTS (see docs/decision-log.md DL-018):
The official `supabase gen types typescript --linked` requires a
Docker/Podman-backed postgres-meta container that this project's build
environment doesn't have (tracked as open technical debt since Module 2 —
DL-008, DL-010, DL-012, DL-015 all reference it). This script is the
documented fallback: it introspects information_schema/pg_enum/pg_proc
directly against a real Postgres instance with every migration applied,
producing the same Database interface shape the official CLI would.

WHEN A REAL SUPABASE PROJECT WITH DOCKER ACCESS IS AVAILABLE, PREFER:
    supabase gen types typescript --linked > src/types/database.ts
This script exists for environments where that isn't possible.

USAGE:
    python3 scripts/generate-database-types.py [--db-url postgresql://...]

    Defaults to reading connection parameters the same way `psql` does
    (PGHOST/PGPORT/PGUSER/PGPASSWORD/PGDATABASE env vars, or --db-url).
    Requires `psql` on PATH — no additional Python packages needed.

WHAT THIS SCRIPT DOES vs WHAT IT DOESN'T:
- Fully automates Tables (Row/Insert/Update) and Enums from
  information_schema/pg_enum — this is where nearly all schema drift
  happens (a migration adds/renames/retypes a column) and is the part
  most dangerous to get wrong by hand.
- Functions (RPC signatures) are NOT fully auto-generated — Postgres's
  information_schema doesn't cleanly expose JS-friendly return shapes
  for RETURNS TABLE functions without significant additional work, and
  hand-writing 5 signatures is a reasonable trade-off against building
  a bespoke SQL-to-TypeScript return-type inferencer. Instead, this
  script maintains a KNOWN_FUNCTIONS registry below and HARD FAILS if
  it finds a public-schema function in the live database that isn't in
  that registry — turning "forgot to add a new RPC's types" from a
  silent gap into a build-time error the next time this script runs.
"""

import argparse
import collections
import subprocess
import sys

TYPE_MAP = {
    "uuid": "string",
    "text": "string",
    "character varying": "string",
    "boolean": "boolean",
    "integer": "number",
    "smallint": "number",
    "bigint": "number",
    "real": "number",
    "double precision": "number",
    "date": "string",
    "time without time zone": "string",
    "timestamp with time zone": "string",
    "jsonb": "Json",
    "ARRAY": "string[]",
}

ENUM_TYPES = {
    "company_type", "lead_stage", "channel", "interaction_outcome",
    "data_source", "action_status", "coaching_dimension",
}

# Columns whose ARRAY base type is actually an enum (company_type[]) —
# Postgres's information_schema doesn't distinguish text[] from
# enum[] cleanly enough to infer this automatically without a second
# join; this is the one manually-maintained exception, same as before.
ENUM_ARRAY_COLUMNS = {("public", "patterns", "company_types"): "company_type"}

# Hand-maintained RPC signatures (see module docstring for why).
# KEEP THIS IN SYNC: the drift check below fails the build if a
# database function exists that isn't listed here.
KNOWN_FUNCTIONS = """      search_interactions: {
        Args: {
          query_embedding: string
          match_user_id: string
          match_threshold?: number
          match_count?: number
        }
        Returns: { interaction_id: string; similarity: number }[]
      }
      universal_search: {
        Args: {
          search_query: string
          search_user_id: string
          result_limit?: number
        }
        Returns: {
          result_type: string
          result_id: string
          result_title: string
          result_subtitle: string
          result_snippet: string
          relevance: number
        }[]
      }
      match_companies_by_name: {
        Args: {
          query_name: string
          match_user_id: string
          similarity_threshold?: number
          match_count?: number
        }
        Returns: { id: string; name: string; similarity: number }[]
      }
      match_contacts_by_name: {
        Args: {
          query_name: string
          match_user_id: string
          similarity_threshold?: number
          match_count?: number
        }
        Returns: { id: string; full_name: string; similarity: number }[]
      }
      count_emails_sent_today: {
        Args: { check_user_id: string }
        Returns: number
      }"""

KNOWN_FUNCTION_NAMES = {
    "search_interactions", "universal_search", "match_companies_by_name",
    "match_contacts_by_name", "count_emails_sent_today",
}

# Trigger functions and extension-provided functions are never part of
# the RPC surface PostgREST exposes to the app — excluded from the
# coverage check, not because they're unimportant, but because they're
# not something src/types/database.ts's Functions section describes.
NON_RPC_FUNCTION_PREFIXES = ("update_", "armor", "array_to_vector", "avg",
    "cosine_distance", "crypt", "dearmor", "decrypt", "digest", "encrypt",
    "gen_random", "gen_salt", "gin_", "gtrgm_", "hmac", "hnsw", "inner_product",
    "ivfflat", "l1_distance", "l2_distance", "pgp_", "set_limit", "show_limit",
    "show_trgm", "similarity", "strict_word_similarity", "sum", "vector",
    "word_similarity")


def run_psql(db_args, sql):
    result = subprocess.run(
        ["psql", *db_args, "-t", "-A", "-F", "|", "-c", sql],
        capture_output=True, text=True, check=True,
    )
    return [line for line in result.stdout.split("\n") if line]


def ts_type(schema, table, col, data_type, udt_name):
    if data_type == "ARRAY":
        enum_base = ENUM_ARRAY_COLUMNS.get((schema, table, col))
        if enum_base:
            return f'Database["public"]["Enums"]["{enum_base}"][]'
        return "string[]"
    if data_type == "USER-DEFINED":
        if udt_name in ENUM_TYPES:
            return f'Database["public"]["Enums"]["{udt_name}"]'
        if udt_name == "vector":
            return "string"  # pgvector returns as a string literal over PostgREST/JS
        return "unknown"
    if data_type == "jsonb":
        return "Json"
    return TYPE_MAP.get(data_type, "unknown")


def render_table(schema, table, cols):
    lines = [f"      {table}: {{", "        Row: {"]
    for col, data_type, udt_name, nullable, _default in cols:
        t = ts_type(schema, table, col, data_type, udt_name)
        lines.append(f"          {col}: {t}{' | null' if nullable else ''}")
    lines += ["        }", "        Insert: {"]
    for col, data_type, udt_name, nullable, default in cols:
        t = ts_type(schema, table, col, data_type, udt_name)
        opt = "?" if (bool(default) or nullable) else ""
        lines.append(f"          {col}{opt}: {t}{' | null' if nullable else ''}")
    lines += ["        }", "        Update: {"]
    for col, data_type, udt_name, nullable, _default in cols:
        t = ts_type(schema, table, col, data_type, udt_name)
        lines.append(f"          {col}?: {t}{' | null' if nullable else ''}")
    lines += ["        }", "        Relationships: []", "      }"]
    return "\n".join(lines)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--db-url", default=None, help="postgresql:// connection string; defaults to psql's normal env vars")
    parser.add_argument("--out", default="src/types/database.ts")
    args = parser.parse_args()

    db_args = [args.db_url] if args.db_url else []

    columns_raw = run_psql(db_args, """
        SELECT table_schema, table_name, column_name, data_type, udt_name, is_nullable, column_default
        FROM information_schema.columns WHERE table_schema IN ('public','embeddings')
        ORDER BY table_schema, table_name, ordinal_position;
    """)
    enums_raw = run_psql(db_args, """
        SELECT t.typname, e.enumlabel FROM pg_type t
        JOIN pg_enum e ON t.oid = e.enumtypid JOIN pg_namespace n ON n.oid = t.typnamespace
        WHERE n.nspname = 'public' ORDER BY t.typname, e.enumsortorder;
    """)
    live_functions_raw = run_psql(db_args, """
        SELECT proname FROM pg_proc WHERE pronamespace = 'public'::regnamespace ORDER BY proname;
    """)

    # ── Drift check: every non-extension public function must be known ──
    live_function_names = {row for row in live_functions_raw}
    uncovered = {
        name for name in live_function_names
        if name not in KNOWN_FUNCTION_NAMES
        and not any(name.startswith(p) for p in NON_RPC_FUNCTION_PREFIXES)
    }
    if uncovered:
        print(
            f"ERROR: found {len(uncovered)} public-schema function(s) not in "
            f"KNOWN_FUNCTIONS: {sorted(uncovered)}\n"
            f"Add their TypeScript signature to KNOWN_FUNCTIONS and "
            f"KNOWN_FUNCTION_NAMES in {__file__} before regenerating.",
            file=sys.stderr,
        )
        sys.exit(1)

    tables = collections.OrderedDict()
    for line in columns_raw:
        schema, table, col, data_type, udt_name, nullable, default = line.split("|")
        tables.setdefault((schema, table), []).append(
            (col, data_type, udt_name, nullable == "YES", default)
        )
    public_tables = [(s, t, c) for (s, t), c in tables.items() if s == "public"]
    embeddings_tables = [(s, t, c) for (s, t), c in tables.items() if s == "embeddings"]

    enums = collections.OrderedDict()
    for line in enums_raw:
        name, label = line.split("|")
        enums.setdefault(name, []).append(label)

    out = []
    out.append('''/**
 * Generated by scripts/generate-database-types.py against a live,
 * migration-verified schema. DO NOT EDIT BY HAND — edits belong in
 * supabase/migrations/*.sql; regenerate this file after every migration
 * (see docs/Development-Guide.md's "Regenerating Database Types").
 *
 * Prefer `supabase gen types typescript --linked` when Docker access to
 * a real Supabase project is available (see DL-018).
 */
export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export interface Database {
  public: {
    Tables: {
''')
    out.append(",\n".join(render_table(s, t, c) for s, t, c in public_tables))
    out.append(f'''
    }}
    Views: Record<string, never>
    Functions: {{
{KNOWN_FUNCTIONS}
    }}
    Enums: {{
''')
    out.append("\n".join(f'      {name}: {" | ".join(f'"{l}"' for l in labels)}' for name, labels in enums.items()))
    out.append('''
    }
  }
  embeddings: {
    Tables: {
''')
    out.append(",\n".join(render_table(s, t, c) for s, t, c in embeddings_tables))
    out.append('''
    }
    Views: Record<string, never>
    Functions: Record<string, never>
    Enums: Record<string, never>
  }
}
''')

    with open(args.out, "w") as f:
        f.write("\n".join(out))

    print(f"written {args.out} ({len(public_tables)} public tables, {len(embeddings_tables)} embeddings tables, {len(enums)} enums, {len(KNOWN_FUNCTION_NAMES)} functions)")


if __name__ == "__main__":
    main()
