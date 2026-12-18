#!/usr/bin/env bash
set -euo pipefail

# Builds a signed release APK for My College Bus using Gradle.
# Requires signing credentials via env vars OR ./keystore.properties (gitignored).
APP_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$APP_DIR"

if [[ -f "keystore.properties" ]]; then
  STORE_FILE="$(grep -E '^storeFile=' keystore.properties | cut -d'=' -f2-)"
  STORE_PASSWORD="$(grep -E '^storePassword=' keystore.properties | cut -d'=' -f2-)"
  KEY_ALIAS="$(grep -E '^keyAlias=' keystore.properties | cut -d'=' -f2-)"
  KEY_PASSWORD="$(grep -E '^keyPassword=' keystore.properties | cut -d'=' -f2-)"
else
  STORE_FILE="${RELEASE_STORE_FILE:-}"
  STORE_PASSWORD="${RELEASE_STORE_PASSWORD:-}"
  KEY_ALIAS="${RELEASE_KEY_ALIAS:-}"
  KEY_PASSWORD="${RELEASE_KEY_PASSWORD:-}"
fi

if [[ -z "$STORE_FILE" || -z "$STORE_PASSWORD" || -z "$KEY_ALIAS" || -z "$KEY_PASSWORD" ]]; then
  echo "Missing signing config. Provide keystore.properties or export:" >&2
  echo "  RELEASE_STORE_FILE, RELEASE_STORE_PASSWORD, RELEASE_KEY_ALIAS, RELEASE_KEY_PASSWORD" >&2
  exit 1
fi

if [[ ! -f "$STORE_FILE" ]]; then
  echo "Keystore file not found: $STORE_FILE" >&2
  exit 1
fi

# Resolve to absolute path for Gradle
STORE_FILE="$(cd "$(dirname "$STORE_FILE")" && pwd)/$(basename "$STORE_FILE")"

if [[ -f ".env.production" ]]; then
  set -a
  # shellcheck disable=SC1091
  source ".env.production"
  set +a
fi

# Never allow ad placeholder UI in release builds
export EXPO_PUBLIC_ADS_PLACEHOLDER=false

if [[ ! -d "android" ]]; then
  npx expo prebuild --platform android --non-interactive
fi

cd android
./gradlew assembleRelease \
  -Pandroid.injected.signing.store.file="$STORE_FILE" \
  -Pandroid.injected.signing.store.password="$STORE_PASSWORD" \
  -Pandroid.injected.signing.key.alias="$KEY_ALIAS" \
  -Pandroid.injected.signing.key.password="$KEY_PASSWORD"

APK_PATH="$APP_DIR/android/app/build/outputs/apk/release/app-release.apk"
echo ""
echo "Signed release APK built:"
echo "  $APK_PATH"
