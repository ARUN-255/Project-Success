#!/usr/bin/env bash
set -euo pipefail

BASE_URL="${BASE_URL:-http://localhost:8080}"
ALLOW_PROD="false"

for arg in "$@"; do
  case "$arg" in
    --i-know-this-is-prod)
      ALLOW_PROD="true"
      ;;
  esac
done

if [[ ! "$BASE_URL" =~ ^https?://(localhost|127\.0\.0\.1|\[::1\])(:[0-9]+)?(/|$) ]] && [[ "$ALLOW_PROD" != "true" ]]; then
  echo "ERROR: Refusing to run load test against non-localhost URL: $BASE_URL" >&2
  echo "Pass --i-know-this-is-prod only if you explicitly intend to target a remote host." >&2
  exit 1
fi

exec k6 run \
  -e BASE_URL="$BASE_URL" \
  -e I_KNOW_THIS_IS_PROD="$ALLOW_PROD" \
  "$(dirname "$0")/live-load.js"
