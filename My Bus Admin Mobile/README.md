# My Bus Admin Mobile

College transport admin Android app (Expo SDK 58, TypeScript strict mode, Expo Router).

> **Status: Scaffold only.** Contains placeholder UI, brand theme tokens, API client wrapper, SecureStore session helpers, and i18n stubs. No real features are implemented yet.

## Placeholder assets

The icons and splash images under `assets/images/` are copied as placeholders from `My College Bus/assets/images/` and should be replaced with dedicated admin branding before release.

## Setup

```bash
cp .env.example .env
npx expo install
npx expo start
```

## Checks

```bash
npx tsc --noEmit
npx expo lint
npx expo export --platform android
```

## Environment variables

- `EXPO_PUBLIC_API_URL` — Backend API base URL (default production example: `https://api.16.4.153.101.sslip.io`)
