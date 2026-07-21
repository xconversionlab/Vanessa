#!/usr/bin/env bash
# Detects drift between the committed src/types/database.ts and what
# scripts/generate-database-types.py would produce against the live
# schema right now. Exit 0 = no drift. Exit 1 = drift found, or the
# regenerator itself failed (e.g. an uncovered RPC function — see that
# script's KNOWN_FUNCTIONS drift check).
#
# Usage:
#   ./scripts/check-types-drift.sh                  # uses psql's normal env vars
#   ./scripts/check-types-drift.sh --db-url <url>    # explicit connection
#
# Run this after applying migrations to a database and before committing
# — see docs/Development-Guide.md "Regenerating Database Types" and
# RELEASE-CHECKLIST.md's migration verification step.

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(dirname "$SCRIPT_DIR")"
COMMITTED_FILE="$REPO_ROOT/src/types/database.ts"
TMP_FILE="$(mktemp)"
trap 'rm -f "$TMP_FILE"' EXIT

if ! python3 "$SCRIPT_DIR/generate-database-types.py" --out "$TMP_FILE" "$@"; then
  echo "FAIL: type generation itself failed — see error above (likely an" >&2
  echo "uncovered RPC function; fix scripts/generate-database-types.py's" >&2
  echo "KNOWN_FUNCTIONS registry before this check can pass)." >&2
  exit 1
fi

# The header comment always differs trivially in wording between runs
# only if the script itself changes; content diff below ignores nothing
# else — a real schema difference will show up as a real Row/Insert/
# Update/Enum line difference.
if diff -q "$COMMITTED_FILE" "$TMP_FILE" > /dev/null 2>&1; then
  echo "PASS: src/types/database.ts matches the live schema exactly."
  exit 0
else
  echo "FAIL: src/types/database.ts is STALE — it does not match the live schema." >&2
  echo "" >&2
  echo "Diff (committed < / live-generated >):" >&2
  diff "$COMMITTED_FILE" "$TMP_FILE" >&2 || true
  echo "" >&2
  echo "Run: python3 scripts/generate-database-types.py" >&2
  echo "then commit the updated src/types/database.ts." >&2
  exit 1
fi
