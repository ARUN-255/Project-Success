#!/usr/bin/env bash
set -euo pipefail

# Generates a release upload keystore for My Bus Tracker.
# Usage: ./scripts/create-keystore.sh [output-path] [alias]
OUT_PATH="${1:-$HOME/keystores/my-bus-tracker-release.jks}"
ALIAS="${2:-my-bus-tracker}"

mkdir -p "$(dirname "$OUT_PATH")"

if [[ -f "$OUT_PATH" ]]; then
  echo "Refusing to overwrite existing keystore: $OUT_PATH" >&2
  exit 1
fi

keytool -genkeypair -v \
  -storetype PKCS12 \
  -keystore "$OUT_PATH" \
  -alias "$ALIAS" \
  -keyalg RSA \
  -keysize 2048 \
  -validity 10000

echo ""
echo "Created keystore: $OUT_PATH (alias: $ALIAS)"
echo "IMPORTANT: Back up this keystore file and its password OUTSIDE this git repository."
echo "Losing it prevents publishing updates with the same signing identity."
