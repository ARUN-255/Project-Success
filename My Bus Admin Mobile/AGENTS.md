# AGENTS.md — My Bus Admin Mobile

## Overview
Android-first Expo SDK 58 mobile app for college transport admins, using TypeScript (`strict: true`) and Expo Router (`src/app/`).

## Conventions
- Install dependencies **only** with `npx expo install` so versions stay aligned with Expo SDK 58.
- Store auth tokens **only** in `expo-secure-store` via `src/utils/session.ts` — never `AsyncStorage`.
- Read backend base URL from `src/config/api.ts` (`EXPO_PUBLIC_API_URL`). Never hardcode secrets or production keys.
- Use brand tokens from `src/theme/index.ts` (matching `My Bus Tracker/` and `My College Bus/`).
- Put all user-facing strings in `src/i18n/en.ts` and `src/i18n/ta.ts`.
- Keep Android `allowBackup: false` and disallow cleartext HTTP traffic via `plugins/withNoCleartextTraffic.js`.
- Run `npx tsc --noEmit` and `npx expo lint` before committing.
