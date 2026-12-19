#!/usr/bin/env bash
# Local round-trip backup + restore verification using a disposable Docker Postgres container.
# Requires Docker running locally. Does NOT touch any production container or volume.

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
CONTAINER_NAME="mybus-restore-test-$$"
TMP_DIR="$(mktemp -d)"
DUMP_FILE="${TMP_DIR}/test.dump"
DB_USER="mybus_test"
SRC_DB="mybus_src"
DST_DB="mybus_restored"

cleanup() {
  docker rm -f "$CONTAINER_NAME" >/dev/null 2>&1 || true
  rm -rf "$TMP_DIR"
}
trap cleanup EXIT

echo "1) Starting disposable postgres:16-alpine container..."
docker run -d --name "$CONTAINER_NAME" \
  -e POSTGRES_USER="$DB_USER" \
  -e POSTGRES_PASSWORD="testpassword" \
  -e POSTGRES_DB="$SRC_DB" \
  postgres:16-alpine >/dev/null

echo "2) Waiting for Postgres readiness..."
for _ in $(seq 1 30); do
  if docker exec "$CONTAINER_NAME" psql -U "$DB_USER" -d "$SRC_DB" -c "SELECT 1" >/dev/null 2>&1; then
    break
  fi
  sleep 1
done

echo "3) Seeding sample schema and data into '${SRC_DB}'..."
docker exec -i "$CONTAINER_NAME" psql -U "$DB_USER" -d "$SRC_DB" -v ON_ERROR_STOP=1 <<'SQL'
CREATE TABLE college (id BIGSERIAL PRIMARY KEY, name TEXT NOT NULL);
CREATE TABLE student (id BIGSERIAL PRIMARY KEY, college_id BIGINT REFERENCES college(id), reg_no TEXT NOT NULL);
INSERT INTO college (name) VALUES ('Demo College'), ('Test College');
INSERT INTO student (college_id, reg_no) VALUES (1, 'S001'), (1, 'S002'), (2, 'S003');
SQL

echo "4) Taking compressed custom-format dump..."
docker exec "$CONTAINER_NAME" pg_dump -U "$DB_USER" -d "$SRC_DB" -Fc --no-owner --no-acl > "$DUMP_FILE"
test -s "$DUMP_FILE"

echo "5) Restoring dump into new empty database '${DST_DB}' using scripts/restore-db.sh..."
PG_CONTAINER="$CONTAINER_NAME" DB_USER="$DB_USER" CREATE_DB=1 \
  "$SCRIPT_DIR/restore-db.sh" "$DUMP_FILE" "$DST_DB"

echo "6) Asserting row counts match..."
COLLEGES="$(docker exec "$CONTAINER_NAME" psql -U "$DB_USER" -d "$DST_DB" -tAc "SELECT COUNT(*) FROM college;" | tr -d '[:space:]')"
STUDENTS="$(docker exec "$CONTAINER_NAME" psql -U "$DB_USER" -d "$DST_DB" -tAc "SELECT COUNT(*) FROM student;" | tr -d '[:space:]')"

if [[ "$COLLEGES" != "2" || "$STUDENTS" != "3" ]]; then
  echo "FAIL: expected college=2 student=3, got college=${COLLEGES} student=${STUDENTS}" >&2
  exit 1
fi

echo "PASS: Backup and restore verified cleanly (college=${COLLEGES}, student=${STUDENTS})."
