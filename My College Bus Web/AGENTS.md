# AGENTS.md — My College Bus Web

## Overview
Installable Progressive Web App (PWA) version of the student app (iPhone-friendly), built with React 19, Vite, TypeScript (`strict: true`), Tailwind CSS, React Router, `vite-plugin-pwa`, MapLibre GL, and Vitest.

## Conventions
- Keep auth tokens in memory + `sessionStorage` via `src/utils/session.ts` — **never** `localStorage`.
- Service worker (`vite-plugin-pwa` in `vite.config.ts`) must cache **only the app shell**, never API responses.
- Read `VITE_API_URL` and `VITE_MAP_KEY` only through `src/config/api.ts` and `src/config/map.ts`.
- Use brand tokens from `src/theme/tokens.ts` (exposed to Tailwind via `tailwind.config.ts`).
- Put all user-facing strings in `src/i18n/en.ts` and `src/i18n/ta.ts`.
- Run `npm run lint`, `npm test`, and `npm run build` before committing.
