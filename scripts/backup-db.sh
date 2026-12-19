#!/usr/bin/env bash
# Automated compressed PostgreSQL backup (custom format -Fc) with verification,
# S3/R2 upload under backups/, and local retention of the last 14 dumps.
#
# Usage:
#   ./scripts/backup-db.sh
#
# Optional environment overrides (read from .env if present and unset):
#   REPO_DIR        Path to repo containing docker-compose.prod.yml (default: script parent dir)
#   ENV_FILE        Path to .env file (default: $REPO_DIR/.env)
#   COMPOSE_FILE    Path to compose file (default: $REPO_DIR/docker-compose.prod.yml)
#   PG_SERVICE      Docker compose service name (default: postgres)
#   BACKUP_DIR      Local folder for dumps (default: $HOME/backups/postgres)
#   KEEP_LAST       Number of local dumps to keep (default: 14)
#   S3_PREFIX       Object key prefix inside bucket (default: backups)
#   SKIP_UPLOAD     Set to 1 to skip S3/R2 upload (for local testing only)

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_DIR="${REPO_DIR:-$(cd "$SCRIPT_DIR/.." && pwd)}"
ENV_FILE="${ENV_FILE:-$REPO_DIR/.env}"
COMPOSE_FILE="${COMPOSE_FILE:-$REPO_DIR/docker-compose.prod.yml}"
PG_SERVICE="${PG_SERVICE:-postgres}"
BACKUP_DIR="${BACKUP_DIR:-$HOME/backups/postgres}"
KEEP_LAST="${KEEP_LAST:-14}"
S3_PREFIX="${S3_PREFIX:-backups}"
SKIP_UPLOAD="${SKIP_UPLOAD:-0}"

read_env() {
  local key="$1"
  local fallback="${2:-}"
  if [[ -n "${!key:-}" ]]; then
    printf '%s' "${!key}"
    return
  fi
  if [[ -f "$ENV_FILE" ]]; then
    local val
    val="$(grep -E "^${key}=" "$ENV_FILE" | tail -n 1 | cut -d= -f2- || true)"
    val="${val%\"}"
    val="${val#\"}"
    val="${val%\'}"
    val="${val#\'}"
    if [[ -n "$val" ]]; then
      printf '%s' "$val"
      return
    fi
  fi
  printf '%s' "$fallback"
}

DB_USER="$(read_env DB_USER mybus)"
DB_NAME="$(read_env DB_NAME mybus)"
R2_BUCKET="$(read_env R2_BUCKET mybus-uploads)"
R2_ACCESS_KEY="$(read_env R2_ACCESS_KEY)"
R2_SECRET_KEY="$(read_env R2_SECRET_KEY)"
STORAGE_REGION="$(read_env STORAGE_REGION ap-south-1)"
STORAGE_ENDPOINT="$(read_env STORAGE_ENDPOINT)"
R2_ACCOUNT_ID="$(read_env R2_ACCOUNT_ID)"

if [[ "$STORAGE_REGION" == "auto" ]]; then
  STORAGE_REGION="us-east-1"
fi

if [[ -z "$STORAGE_ENDPOINT" && -n "$R2_ACCOUNT_ID" ]]; then
  STORAGE_ENDPOINT="https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com"
fi

mkdir -p "$BACKUP_DIR"
chmod 700 "$BACKUP_DIR"

TIMESTAMP="$(TZ=Asia/Kolkata date +%Y-%m-%d_%H-%M-%S)"
OUT_FILE="${BACKUP_DIR}/mybus_${TIMESTAMP}.dump"
TMP_FILE="${OUT_FILE}.tmp"

cleanup_tmp() {
  rm -f "$TMP_FILE"
}
trap cleanup_tmp EXIT

echo "[$(date -Is)] Starting compressed pg_dump for database '${DB_NAME}'"
docker compose -f "$COMPOSE_FILE" exec -T "$PG_SERVICE" \
  pg_dump -U "$DB_USER" -d "$DB_NAME" -Fc --no-owner --no-acl > "$TMP_FILE"

if [[ ! -s "$TMP_FILE" ]]; then
  echo "ERROR: Backup dump file is empty." >&2
  exit 1
fi

echo "[$(date -Is)] Verifying dump TOC with pg_restore --list"
TOC_LINES="$(docker compose -f "$COMPOSE_FILE" exec -T "$PG_SERVICE" pg_restore --list < "$TMP_FILE" | wc -l | tr -d ' ')"
if [[ "${TOC_LINES:-0}" -lt 5 ]]; then
  echo "ERROR: Dump TOC verification failed (only ${TOC_LINES:-0} lines)." >&2
  exit 1
fi

mv "$TMP_FILE" "$OUT_FILE"
chmod 600 "$OUT_FILE"
SIZE_HUMAN="$(du -h "$OUT_FILE" | cut -f1)"
echo "[$(date -Is)] Dump verified: $(basename "$OUT_FILE") (${SIZE_HUMAN}, ${TOC_LINES} TOC lines)"

if [[ "$SKIP_UPLOAD" != "1" ]]; then
  if ! command -v aws >/dev/null 2>&1; then
    echo "ERROR: 'aws' CLI not found on PATH. Install awscli or set SKIP_UPLOAD=1." >&2
    exit 1
  fi
  if [[ -z "$R2_BUCKET" ]]; then
    echo "ERROR: R2_BUCKET is not configured." >&2
    exit 1
  fi

  DEST="s3://${R2_BUCKET}/${S3_PREFIX}/$(basename "$OUT_FILE")"
  echo "[$(date -Is)] Uploading dump to ${S3_PREFIX}/$(basename "$OUT_FILE")"

  AWS_ENV=()
  if [[ -n "$R2_ACCESS_KEY" && -n "$R2_SECRET_KEY" ]]; then
    AWS_ENV+=("AWS_ACCESS_KEY_ID=${R2_ACCESS_KEY}" "AWS_SECRET_ACCESS_KEY=${R2_SECRET_KEY}")
  fi
  AWS_ENV+=("AWS_DEFAULT_REGION=${STORAGE_REGION}")

  AWS_ARGS=(s3 cp "$OUT_FILE" "$DEST" --only-show-errors)
  if [[ -n "$STORAGE_ENDPOINT" ]]; then
    AWS_ARGS+=(--endpoint-url "$STORAGE_ENDPOINT")
  fi

  env "${AWS_ENV[@]}" aws "${AWS_ARGS[@]}"
  echo "[$(date -Is)] Upload complete: ${S3_PREFIX}/$(basename "$OUT_FILE")"
fi

echo "[$(date -Is)] Pruning local dumps (keeping last ${KEEP_LAST})"
mapfile -t DUMP_FILES < <(ls -1t "${BACKUP_DIR}"/mybus_*.dump 2>/dev/null || true)
if (( ${#DUMP_FILES[@]} > KEEP_LAST )); then
  for OLD in "${DUMP_FILES[@]:KEEP_LAST}"; do
    rm -f "$OLD"
    echo "[$(date -Is)] Removed old local dump: $(basename "$OLD")"
  done
fi

echo "[$(date -Is)] Backup finished successfully."
