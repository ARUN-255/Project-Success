#!/usr/bin/env bash
set -euo pipefail

: "${BACKUP_BUCKET:?BACKUP_BUCKET must be set (e.g. s3 bucket name without s3://)}"
BACKUP_DIR="${BACKUP_DIR:-/var/backups/mybus}"
PG_CONTAINER="${PG_CONTAINER:-project-success-postgres-1}"
DB_USER="${DB_USER:-mybus}"
DB_NAME="${DB_NAME:-mybus}"
RETENTION_DAYS="${RETENTION_DAYS:-3}"

mkdir -p "$BACKUP_DIR"

TIMESTAMP=$(TZ=Asia/Kolkata date +%Y-%m-%d_%H-%M-%S)
OUT_FILE="${BACKUP_DIR}/mybus_${TIMESTAMP}.sql.gz"

echo "[$(date -Is)] Starting pg_dump -> ${OUT_FILE}"
docker exec "$PG_CONTAINER" pg_dump -U "$DB_USER" -d "$DB_NAME" --no-owner --no-acl | gzip > "$OUT_FILE"

if [ ! -s "$OUT_FILE" ]; then
  echo "ERROR: Backup file is empty: $OUT_FILE" >&2
  exit 1
fi

echo "[$(date -Is)] Uploading to s3://${BACKUP_BUCKET}/postgres/$(basename "$OUT_FILE")"
aws s3 cp "$OUT_FILE" "s3://${BACKUP_BUCKET}/postgres/$(basename "$OUT_FILE")" --only-show-errors

echo "[$(date -Is)] Pruning local backups older than ${RETENTION_DAYS} days"
find "$BACKUP_DIR" -type f -name "mybus_*.sql.gz" -mtime +"$RETENTION_DAYS" -delete

echo "[$(date -Is)] Backup complete: $(basename "$OUT_FILE")"
