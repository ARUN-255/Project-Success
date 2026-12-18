# Project-Success Architecture

All client apps and web portals talk to the same shared Spring Boot REST API (`Backend/`), backed by PostgreSQL 16 (Flyway-migrated) and Redis 7.

| App / Site | Stack | Users | Status |
| --- | --- | --- | --- |
| `Backend/` | Spring Boot 4, Java 17, PostgreSQL 16, Redis 7, Flyway | Shared API for all clients | Built |
| `My Bus Tracker/` | Expo SDK 58, React Native, TypeScript | Bus drivers (Android) | Built |
| `My College Bus/` | Expo SDK 58, React Native, TypeScript, MapLibre | Students (Android) | Built |
| `My Bus Admin/` | React 19, Vite, Tailwind CSS, MapLibre GL | College transport admins (web) | Built |
| `Bronzera Admin Control/` | React, Vite | Bronzera Labs super-admins (web) | In progress |
| `My Bus Admin Mobile/` | Expo SDK 58, Expo Router, TypeScript (strict) | College transport admins (Android) | Scaffold only |
| `My College Bus Web/` | React 19, Vite, TypeScript (strict), Tailwind CSS, `vite-plugin-pwa`, MapLibre GL | Students (iPhone / web PWA) | Scaffold only |

## Shared Backend
- Production API URL: `https://api.16.4.153.101.sslip.io`
- Authentication: JWT Bearer tokens (mobile apps store tokens in `expo-secure-store`; web portals store tokens in memory + `sessionStorage`, never `localStorage`).
- Maps: MapTiler styles rendered with MapLibre (`EXPO_PUBLIC_MAP_KEY` / `VITE_MAP_KEY`).
