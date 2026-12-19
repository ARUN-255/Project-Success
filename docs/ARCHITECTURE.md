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


## Announcements & Learned Arrival Times

### Announcements Flow (V13)
1. Admin submits a plain-text notice via `My Bus Admin` (`/announcements`), optionally including Tamil text, selecting either whole college or a single route, severity (`INFO` / `WARNING`), and expiry (`1–30` days).
2. Admin UI calls `GET /api/v1/announcements/recipient-count` first and displays a confirmation dialog: *"This will notify N students."*
3. `POST /api/v1/announcements` persists the row inside a transaction, enforces tenant ownership, plain-text (no HTML), length limits, expiry bounds, and a 5/hr per-admin Redis rate limit.
4. After commit, `PushNotificationService.notifyAnnouncement` acquires a 30-day Redis dedup key (`push:announcement:<id>`), filters active students with `notify_announcements = TRUE` (college-wide or subscribed to `routeId`), groups device tokens by language (`en`/`ta`), and dispatches via the existing 500-batch `PushSender` with `data.type = "announcement"` and `data.announcementId`.
5. Student mobile and web apps fetch `GET /api/v1/me/announcements?lang=<en|ta>`, track the last seen announcement ID locally for the Home unread dot, and (on mobile) route notification taps directly to `/announcements`.

### Learned Arrival Times Flow (V14)
1. During trips, `LocationService.checkStopArrival` records `stop_arrival (trip_id, stop_id, arrived_at, scheduled_time)` when a ping is within 80 m of one of the next three stops.
2. Nightly `LocationRetentionJob` (guarded by Redis lock `lock:retention:location`) deletes `location_ping` rows older than `30` days (for non-`RUNNING` trips) and `stop_arrival` rows older than `120` days.
3. On `GET /api/v1/routes/{id}/stops`, `StopArrivalPredictionService` reads Redis key `eta:typical:<routeId>:<tripType>` (15-min TTL). On miss, it queries the last 20 qualifying arrivals per stop, skipping `AUTO_ENDED`/`AUTO` trips and `MISSED_START` alert dates, computes the median `(actual - scheduled)` in minutes (IST), and returns predictions only when `sampleCount >= 5`.
4. Live trip ETAs continue to come from `EtaService`; learned arrival times are displayed before a trip starts (admin route editor and student mobile/web preview cards).


## Account Deletion, Legal Pages & Admin CSV Imports

### Account Deletion
- `DELETE /api/v1/me/account` accepts both `STUDENT` and `DRIVER` roles (requires re-authentication via `googleIdToken`, `otpCode`, or driver `password`).
- Uses dedicated anonymization helpers on `StudentService` and `DriverService` (never hard-deleting historical `trip` or `location_ping` rows), deletes student `device_token` rows, revokes existing JWTs via `token_version`, frees unique identifiers for clean re-registration, and logs a no-PII audit entry.
- Controlled by `app.account-deletion.grace-days` (default `0`).

### Legal Pages
- `My College Bus Web/` serves public (unauthenticated) EN/TA routes at `/privacy` and `/terms`, referencing actual retention periods (`30` days `location_ping`, `120` days `stop_arrival`) and in-app deletion (`Profile → Delete my account`).
- Owner placeholders (`[COMPANY_NAME]`, `[COMPANY_ADDRESS]`, `[SUPPORT_EMAIL]`) must be filled in before Play Store submission.
- Linked from Student Web (`Login`, `Profile`), Student Mobile (`college.tsx`), and Driver Mobile (`login.tsx`).

### Bus & Driver CSV Imports
- `POST /api/v1/buses/import` (`bus_number,registration_number,bus_type`) and `POST /api/v1/drivers/import` (`email,name,login_id,password,dob`) match the existing schema without adding columns.
- Admin UI (`My Bus Admin/`) provides a reusable `CsvImportModal` on `BusesPage` and `DriversPage` with downloadable sample templates, dry-run validation preview, and row-level error display.
