#!/usr/bin/env bash
set -euo pipefail

# Prints the SHA-1 fingerprint of a release keystore for Google Sign-In OAuth setup.
# Usage: ./scripts/print-sha1.sh [keystore-path] [alias]
KEYSTORE_PATH="${1:-${RELEASE_STORE_FILE:-}}"
ALIAS="${2:-${RELEASE_KEY_ALIAS:-my-college-bus}}"

if [[ -z "$KEYSTORE_PATH" && -f "keystore.properties" ]]; then
  KEYSTORE_PATH="$(grep -E '^storeFile=' keystore.properties | cut -d'=' -f2-)"
  ALIAS="${2:-$(grep -E '^keyAlias=' keystore.properties | cut -d'=' -f2-)}"
fi

if [[ -z "$KEYSTORE_PATH" || ! -f "$KEYSTORE_PATH" ]]; then
  echo "Usage: ./scripts/print-sha1.sh <path-to-keystore.jks> [alias]" >&2
  echo "Or set RELEASE_STORE_FILE / provide keystore.properties." >&2
  exit 1
fi

keytool -list -v -keystore "$KEYSTORE_PATH" -alias "$ALIAS" | grep -E "SHA1:|SHA256:"
