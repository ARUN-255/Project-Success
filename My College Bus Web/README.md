# My College Bus Web

Installable web (PWA) version of the student app, built with React 19, Vite, TypeScript (strict mode), Tailwind CSS, React Router, `vite-plugin-pwa`, MapLibre GL (installed, not wired yet), and Vitest.

> **Status: Scaffold only.** Contains placeholder routes, brand theme tokens, API client wrapper, in-memory + `sessionStorage` token helpers, i18n stubs, and a smoke test. No real features are implemented yet.

## Plan

- **Shared backend**: Reuses the exact same Spring Boot API (`VITE_API_URL`, e.g. `https://api.16.4.153.101.sslip.io`) as the Android apps and admin portal.
- **Deployment**: Deploys to **Cloudflare Pages** using the same setup as `My Bus Admin/` (`public/_redirects` for SPA fallback and `public/_headers` for security headers + CSP).
- **iPhone / Web install**: Students open the site in Safari (iOS) or Chrome and tap **Add to Home Screen** to install it as a standalone app without the App Store. The service worker caches **only the app shell**, never API responses.

## Placeholder assets

`public/favicon.svg` and `public/icons/*.png` are placeholders and should be replaced with final PWA icons before launch.

## Setup

```bash
cp .env.example .env
npm install
npm run dev
```

## Checks

```bash
npm run lint
npm test
npm run build
npm run preview
```

## Environment variables

- `VITE_API_URL` — Backend API base URL (e.g. `https://api.16.4.153.101.sslip.io`)
- `VITE_MAP_KEY` — MapTiler API key (optional until live map is implemented)
