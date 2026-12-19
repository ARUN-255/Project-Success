#!/usr/bin/env bash
# Restore a custom-format PostgreSQL dump (.dump) into a target database
# (typically a new, empty database for verification or disaster recovery).
#
# Usage:
#   ./scripts/restore-db.sh <path-to-dump-file> <target-db-name>
#
# Optional environment overrides:
#   PG_CONTAINER    Docker container name running Postgres (default: auto-detected via compose)
#   COMPOSE_FILE    Path to compose file (default: <repo>/docker-compose.prod.yml)
#   PG_SERVICE      Compose service name (default: postgres)
#   DB_USER         Postgres user (default: mybus)
#   CREATE_DB       Set to 1 to create <target-db-name> if it does not exist (default: 0)

set -euo pipefail

if [[ $# -ne 2 ]]; then
  echo "Usage: $0 <dump-file> <target-db-name>" >&2
  exit 1
fi

DUMP_FILE="$1"
TARGET_DB="$2"

if [[ ! -s "$DUMP_FILE" ]]; then
  echo "ERROR: Dump file not found or empty: $DUMP_FILE" >&2
  exit 1
fi

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
COMPOSE_FILE="${COMPOSE_FILE:-$REPO_DIR/docker-compose.prod.yml}"
PG_SERVICE="${PG_SERVICE:-postgres}"
DB_USER="${DB_USER:-mybus}"
CREATE_DB="${CREATE_DB:-0}"

pg_exec() {
  if [[ -n "${PG_CONTAINER:-}" ]]; then
    docker exec -i "$PG_CONTAINER" "$@"
  else
    docker compose -f "$COMPOSE_FILE" exec -T "$PG_SERVICE" "$@"
  fi
}

echo "[$(date -Is)] Validating dump file TOC..."
TOC_LINES="$(pg_exec pg_restore --list < "$DUMP_FILE" | wc -l | tr -d ' ')"
if [[ "${TOC_LINES:-0}" -lt 1 ]]; then
  echo "ERROR: Invalid or empty dump TOC." >&2
  exit 1
fi
echo "[$(date -Is)] Dump TOC ok (${TOC_LINES} entries)"

if [[ "$CREATE_DB" == "1" ]]; then
  echo "[$(date -Is)] Creating target database '${TARGET_DB}' if needed..."
  EXISTS="$(pg_exec psql -U "$DB_USER" -d postgres -tAc "SELECT 1 FROM pg_database WHERE datname = '${TARGET_DB}'" | tr -d '[:space:]')"
  if [[ "$EXISTS" != "1" ]]; then
    pg_exec createdb -U "$DB_USER" "$TARGET_DB"
  fi
fi

echo "[$(date -Is)] Restoring into database '${TARGET_DB}'..."
pg_exec pg_restore -U "$DB_USER" -d "$TARGET_DB" --no-owner --no-acl --exit-on-error < "$DUMP_FILE"

echo "[$(date -Is)] Verifying row counts across key tables in '${TARGET_DB}':"
pg_exec psql -U "$DB_USER" -d "$TARGET_DB" -v ON_ERROR_STOP=1 <<'SQL'
SELECT table_name,
       (xpath('/row/cnt/text()',
              query_to_xml(format('SELECT count(*) AS cnt FROM %I.%I', table_schema, table_name), false, true, '')))[1]::text::int AS row_count
FROM information_schema.tables
WHERE table_schema = 'public'
  AND table_type = 'BASE TABLE'
ORDER BY table_name;
SQL

echo "[$(date -Is)] Restore complete for '${TARGET_DB}'."
