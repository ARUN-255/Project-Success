# MyBus Backend

Spring Boot 4 / Java 17 REST API with PostgreSQL 16 (Flyway) and Redis 7.

## Route Editor API (ADMIN / OWNER)

All endpoints enforce college isolation (`assertCollegeAccess`). `ADMIN` users are scoped to their own college; `OWNER` users can access any college (passing `collegeId` when listing).

### 1. List routes (with optional inactive)
`GET /api/v1/routes?includeInactive=true`
- For `STUDENT` and `DRIVER`, `includeInactive` is ignored and only active routes are returned.
- Response: `[{ "id": 1, "busId": 2, "name": "R-01 Tambaram", "active": true }]`

### 2. Replace stops for one trip (`MORNING` or `EVENING`)
`PUT /api/v1/routes/{routeId}/stops?regeneratePath=false`
```json
{
  "tripType": "MORNING",
  "stops": [
    { "stopId": 10, "time": "07:15" },
    { "stopId": 11, "time": "07:35" },
    { "stopId": 12, "time": "08:00" }
  ]
}
```
Validation rules:
- At least 2 stops, no duplicate `stopId`, every stop must belong to the route's college.
- Times must be strictly increasing along the list order.
- Returns `409 Conflict` if the route has a `RUNNING` trip.
- Deletes that trip's `route_path` row, clears `distance_along_path_m`, evicts Redis stop/path caches, and removes `student_route_pref` rows for that trip whose stop is no longer on the list.
- Response:
```json
{
  "routeId": 1,
  "tripType": "MORNING",
  "stops": [
    {
      "stopId": 10,
      "stopName": "Tambaram",
      "latitude": 12.9249,
      "longitude": 80.1000,
      "sequenceOrder": 1,
      "morningTime": "07:15:00",
      "eveningTime": "07:15:00"
    }
  ],
  "affectedStudents": 2
}
```
- Optional `?regeneratePath=true` invokes the existing path generation service (subject to the hourly rate limit).

### 3. Update route metadata
`PATCH /api/v1/routes/{routeId}`
```json
{ "name": "R-01 Tambaram Express", "active": false }
```
Response: updated `RouteResponse`.

### 4. Update a stop (rename or move)
`PATCH /api/v1/routes/stops/{stopId}`
```json
{ "name": "Tambaram West", "latitude": 12.9255, "longitude": 80.1012 }
```
If `latitude` or `longitude` changes, all `route_path` rows for routes using that stop are deleted, `distance_along_path_m` is reset to `NULL`, and Redis stop/path caches are evicted.

### 5. Delete an unused stop
`DELETE /api/v1/routes/stops/{stopId}`
- Returns `204 No Content` if the stop is on no route.
- Returns `409 Conflict` naming the routes that still use it.

## Admin Dashboard, Bulk Schedules, Student Search & Trip History (V8)

Migration `V8__run_schedule_note.sql` adds a nullable `note VARCHAR(100)` column to `run_schedule`.

All endpoints below require `ADMIN` or `OWNER` roles. `OWNER` must pass `collegeId`; an `ADMIN` accessing another college receives `403 Forbidden`.

### 1. Student search
`GET /api/v1/students?q=arun&department=CSE&page=0&size=20`
- Optional `q` performs a case-insensitive substring match against `regNo` or `name`, combined with the existing `department` filter and pagination.

### 2. Bulk run schedule upsert
`POST /api/v1/schedules/bulk` (optional `?collegeId=` for `OWNER`)
```json
{
  "routeIds": null,
  "days": [
    {
      "date": "2026-12-21",
      "morningStart": "06:30",
      "morningEnd": "09:30",
      "eveningStart": "15:00",
      "eveningEnd": "18:30",
      "running": true
    },
    {
      "date": "2026-12-22",
      "running": false,
      "note": "Pongal Holiday"
    }
  ]
}
```
- `routeIds: null` applies to all active routes of the college.
- Maximum `62` days per request. Upserts all route × day rows in one transaction.
- `ScheduleDayInput` and `ScheduleResponse` both include optional `note` (`<= 100` chars).

Response:
```json
{
  "routesWritten": 12,
  "daysWritten": 2,
  "totalUpserts": 24
}
```

### 3. Live dashboard overview
`GET /api/v1/dashboard/live` (optional `?collegeId=` for `OWNER`)
- Designed for 10-second polling using a fixed number of DB queries (no query per route) and timed with Micrometer metric `mybus.dashboard.live`.
- Uses the same stale threshold as `/api/v1/locations/live` (`ageSeconds > 20` is `stale: true`).
- Computed status per active route: `RUNNING`, `SIGNAL_LOST`, `NOT_STARTED_LATE`, `SCHEDULED`, `NOT_RUNNING_TODAY`.

Response:
```json
{
  "generatedAt": "2026-12-18T04:00:00Z",
  "date": "2026-12-18",
  "summary": {
    "running": 1,
    "signalLost": 1,
    "notStartedLate": 1,
    "scheduled": 2,
    "notRunningToday": 0,
    "openAlerts": 1
  },
  "routes": [
    {
      "routeId": 1,
      "routeName": "Demo North Loop",
      "busNumber": "D1",
      "schedule": {
        "running": true,
        "morningStart": "06:30:00",
        "morningEnd": "09:30:00",
        "eveningStart": "15:00:00",
        "eveningEnd": "18:30:00",
        "note": null
      },
      "activeTrip": {
        "id": 10,
        "tripType": "MORNING",
        "driverName": "Demo Driver",
        "startedAt": "2026-12-18T03:45:00Z"
      },
      "latestPing": {
        "lat": 13.0827,
        "lon": 80.2707,
        "speedKmh": 32.5,
        "ageSeconds": 5,
        "stale": false
      },
      "status": "RUNNING"
    }
  ]
}
```

### 4. Trip history
`GET /api/v1/trips/history?routeId=1&from=2026-12-11&to=2026-12-18&page=0&size=20` (optional `?collegeId=` for `OWNER`)
- Defaults to the last 7 days ending today. `size` must be between `1` and `100`.
- Ordered newest first (`startedAt DESC`).

Response:
```json
{
  "content": [
    {
      "tripId": 10,
      "routeId": 1,
      "routeName": "Demo North Loop",
      "busNumber": "D1",
      "driverName": "Demo Driver",
      "tripType": "MORNING",
      "status": "ENDED",
      "startedAt": "2026-12-18T02:00:00Z",
      "endedAt": "2026-12-18T02:42:00Z",
      "endedBy": "DRIVER",
      "durationMinutes": 42
    }
  ],
  "page": 0,
  "size": 20,
  "totalElements": 1,
  "totalPages": 1
}
```

## Push Notifications (V9, Optional FCM)

Migration `V9__push_notifications.sql` adds the `device_token` table and notification preference flags on `student` (`notify_started`, `notify_near`, `notify_not_running`, all default `true`).

### Configuration
- `FIREBASE_CREDENTIALS_FILE`: path to the Firebase service-account JSON **outside the repo**. When unset or blank, the backend starts normally, logs one line that push is disabled, and all notification calls become no-ops.
- `PUSH_NEAR_ETA_MINUTES` (default `5`): ETA threshold for the "bus near your stop" notification.
- `PUSH_NEAR_DISTANCE_METERS` (default `1000`): distance threshold for the "bus near your stop" notification.
- Never mount or commit the Firebase JSON inside the repository. Run with `docker compose -f docker-compose.prod.yml -f docker-compose.push.yml ...` so the read-only bind mount stays in `docker-compose.push.yml`.

### Student endpoints (`STUDENT` role)
- `PUT /api/v1/me/device-token`: `{ "token": "...", "platform": "ANDROID|IOS|WEB", "appVersion": "1.0.0", "language": "en|ta" }` (`language` optional, defaults to `"en"`) — upsert by token (moves token to the current student if it changed hands). Rate-limited to 20 calls/minute per student.
- `DELETE /api/v1/me/device-token`: `{ "token": "..." }` — delete token on logout.
- `GET /api/v1/me/notification-prefs` — returns `{ notifyStarted, notifyNear, notifyNotRunning }`.
- `PATCH /api/v1/me/notification-prefs` — partially updates any subset of the 3 flags.

### Triggers & metrics
- **Bus started** (`TripService.startTrip`), **Bus near your stop** (`LocationService.processPing`, cached watched-stop set + Redis dedup), **Bus not running** (`TripService.recordMissedStart`).
- Android notification channel ID: `bus-updates`.
- Batch sends of up to 500 tokens per FCM call; `UNREGISTERED` / `INVALID_ARGUMENT` / `SENDER_ID_MISMATCH` tokens are deleted automatically.
- Metrics: `mybus.push.sent` (tag `type`), `mybus.push.failed` (tag `type`), and timer `mybus.push.send` (tag `type`).

## Location Data Retention (V11)

`LocationRetentionJob` runs nightly at **03:30 IST** behind Redis lock `lock:retention:location`.
- Config: `app.retention.location-days` / env var `LOCATION_RETENTION_DAYS` (default `30`).
- Deletes `location_ping` rows older than the cutoff in batches of `10,000` with a short pause between batches.
- Never deletes pings belonging to a currently `RUNNING` trip.
- Metric: `mybus.retention.deleted` (counter).
- Indexes added in `V11__location_retention_indexes.sql`: `idx_ping_recorded_at (recorded_at)` and `idx_ping_trip_id_desc (trip_id, id DESC)`.


## Announcements & Learned Arrival Times (V13–V14)

### Auth Config
- `GET /api/v1/auth/config` (public): returns `{ "googleEnabled": boolean, "otpEnabled": boolean }` derived from `app.google.client-ids` (or `app.google.client-id`) and `spring.mail.username`. Student web hides email-OTP when `otpEnabled` is `false`.

### Announcements (V13)
- Migration `V13__announcements.sql` creates `announcement` (`college_id`, optional `route_id`, plain-text `title` <= 80, `body` <= 500, optional `title_ta`/`body_ta`, `severity` `INFO|WARNING`, `created_by`, `created_at`, `expires_at`) and adds `student.notify_announcements` (default `TRUE`).
- Admin endpoints (`ADMIN`/`OWNER`, tenant-checked):
  - `POST /api/v1/announcements` — rejects HTML, enforces expiry `1h–30d` (default `7d`), rate-limited `5/hr` per admin (`429`).
  - `GET /api/v1/announcements` — paged, includes expired, optional `routeId` filter.
  - `GET /api/v1/announcements/recipient-count` — optional `routeId`, returns `{ "count": N }`.
  - `DELETE /api/v1/announcements/{id}`.
- Student endpoint:
  - `GET /api/v1/me/announcements?lang=en|ta` — non-expired notices for student's college (college-wide or routes in `student_route_pref`), newest first, max 30, localized with Tamil text when present.
- Push flow: dispatches after commit on the async executor with Redis dedup (`push:announcement:<id>`, 30d TTL), respects `notify_announcements`, localizes per device token language, sets `data.type = "announcement"` and `data.announcementId`.

### Learned Arrival Times (V14)
- Migration `V14__stop_arrival_learned_eta.sql` adds `stop_arrival.scheduled_time TIME` and `idx_stop_arrival_arrived_at` on the existing `stop_arrival` table (from V1).
- `LocationService.checkStopArrival` records `scheduled_time` alongside `arrived_at`.
- `StopArrivalPredictionService` computes the **median** of `(actual - scheduled)` over the last 20 qualifying trips per `(routeId, tripType, stopId)`:
  - Excludes `AUTO_ENDED` / `ended_by = 'AUTO'` trips and days with a `MISSED_START` alert.
  - Requires `>= 5` samples; omits prediction otherwise.
  - Cached in Redis at `eta:typical:<routeId>:<tripType>` for 15 minutes (recomputed on cache miss).
- Exposed additively on `GET /api/v1/routes/{routeId}/stops` as `typicalArrival`, `sampleCount`, `typicalDelayMinutes`. Never replaces live ETA during a running trip.

### Environment Variables
| Variable | Property | Default | Purpose |
| --- | --- | --- | --- |
| `GOOGLE_CLIENT_IDS` | `app.google.client-ids` | `""` | Comma-separated Google OAuth client IDs (Android + Web). Falls back to `app.google.client-id`. |
| `SPRING_MAIL_USERNAME` | `spring.mail.username` | `""` | When blank, `otpEnabled` is `false` on `GET /api/v1/auth/config`. |
| `APP_RETENTION_LOCATION_DAYS` | `app.retention.location-days` | `30` | Retention window for `location_ping`. |
| `APP_RETENTION_STOP_ARRIVAL_DAYS` | `app.retention.stop-arrival-days` | `120` | Retention window for `stop_arrival`. |


## Account Deletion (Play Store Compliance)

- `DELETE /api/v1/me/account` (`STUDENT` or `DRIVER` role)
  - Request body: `{ "googleIdToken": "...", "otpCode": "...", "password": "..." }` (provide the credential matching how the user logs in: `STUDENT` uses `googleIdToken` or `otpCode`; `DRIVER` uses `password`, `googleIdToken`, or `otpCode`).
  - Config: `app.account-deletion.grace-days` (default `0` — immediate anonymization).
  - Behaviour:
    - Anonymizes and deactivates the row via dedicated helpers (`StudentService.anonymizeAndDeactivate`, `DriverService.anonymizeAndDeactivate`) without hard-deleting rows referenced by historical trips or location pings.
    - **Student:** deletes `device_token` and `student_route_pref` rows, sets `reg_no = "DELETED-<id>"`, `name = "Deleted User"`, `address = NULL`, `dob = 1970-01-01`, `college_email = NULL`, `active = FALSE`, clears notification/share flags, and bumps `token_version` (updating Redis cache). `department`/`year` are kept for aggregate reporting because both columns are `NOT NULL`.
    - **Driver:** sets `login_id = NULL`, `email = NULL`, `name = "Deleted Driver"`, `password_hash = NULL`, `dob = NULL`, `active_device_id = NULL`, `active = FALSE`, and bumps `token_version`.
    - Frees up the original `reg_no`, `college_email`, `email`, and `login_id` so the user can register again later.
    - Logs an audit entry containing only `userId`, `role`, `graceDays`, and `timestamp` (no PII).

## Bus & Driver CSV Import (ADMIN / OWNER)

Both endpoints reuse the existing `dryRun=true|false` preview-then-confirm pattern from `POST /api/v1/students/upload` (`collegeId` optional for `OWNER`, tenant-enforced for `ADMIN`), with a `20/hr` per-admin Redis rate limit and max `1,000` rows. Nothing is written unless `dryRun=false` **and** `errorCount == 0`.

- `POST /api/v1/buses/import?dryRun=true|false`
  - Required headers: `bus_number,registration_number,bus_type` (`AC` or `NON_AC`).
  - Validates required fields, max length (`30`), in-file duplicates, and existing `bus_number` per college.
- `POST /api/v1/drivers/import?dryRun=true|false`
  - Required headers: `email,name`. Optional headers: `login_id,password,dob` (`YYYY-MM-DD`, password min `8` chars).
  - Validates email format, in-file duplicates, and existing `email` / `login_id`.
- Response: `{ "validCount": N, "errorCount": M, "errors": ["Row 2: ..."], "validRows": [...] }`.
