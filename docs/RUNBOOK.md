# Operations Runbook (My Bus / Project-Success)

Plain-English, copy-paste guide for keeping the live server healthy. **Never paste `.env` contents, passwords, JWT secrets, API keys, or Firebase JSON files into chat or GitHub.**

Server quick facts:
- Live API: `https://api.16.4.153.101.sslip.io`
- Admin Portal: `https://project-success.pages.dev`
- SSH user & folder: `sudo su - deploy && cd ~/Project-Success`
- Compose command: `docker compose -f docker-compose.prod.yml -f docker-compose.push.yml`

---

## 1. Check that everything is healthy

```bash
cd ~/Project-Success
docker compose -f docker-compose.prod.yml -f docker-compose.push.yml ps
curl -fsS https://api.16.4.153.101.sslip.io/healthz; echo ""
free -m
df -h /
docker stats --no-stream
```

Healthy means:
- `backend`, `postgres`, `redis`, and `caddy` all show `Up`.
- `/healthz` returns `{"groups":["liveness","readiness"],"status":"UP"}`.
- `df -h /` is under `80%` used.
- `free -m` shows healthy `available` memory (flag if `free` drops under `300 MB` with low `available`, or if `available` drops under `300 MB`).

---

## 2. API is down or `/healthz` fails

1. Check which container stopped or restarted:
   ```bash
   cd ~/Project-Success
   docker compose -f docker-compose.prod.yml -f docker-compose.push.yml ps
   docker compose -f docker-compose.prod.yml -f docker-compose.push.yml logs --tail=120 backend
   ```
2. If only `backend` exited or hung, restart **only** `backend` (never restart `postgres` or `redis` unless they are down):
   ```bash
   docker compose -f docker-compose.prod.yml -f docker-compose.push.yml up -d --no-deps backend
   docker compose -f docker-compose.prod.yml -f docker-compose.push.yml logs -f --tail=80 backend
   ```
3. Check HTTPS proxy (`caddy`) if `/healthz` works locally on port 8080 but fails over the internet:
   ```bash
   docker compose -f docker-compose.prod.yml -f docker-compose.push.yml logs --tail=80 caddy
   ```

---

## 3. Postgres disk is full (`df -h /` near 90–100%)

**Never run `docker volume rm`, `docker compose down -v`, or `DELETE`/`TRUNCATE` SQL manually.**

1. Check what is using disk:
   ```bash
   df -h /
   du -sh ~/backups/* 2>/dev/null || true
   docker system df
   ```
2. Check if the nightly location retention job ran (keeps 30 days by default, runs at `03:30 IST`):
   ```bash
   docker compose -f docker-compose.prod.yml -f docker-compose.push.yml logs backend \
     | grep -i "retention" | tail -n 10
   ```
3. Free safe space:
   - Remove **only** old stopped container images (never volumes):
     ```bash
     docker image prune -a --filter "until=168h"
     ```
   - Confirm backups are uploaded to S3/R2, then keep only the latest local dumps in `~/backups/postgres`.
4. If the table itself is still large because you have many buses/routes, lower `LOCATION_RETENTION_DAYS` in `.env` (e.g. `14`), restart only `backend`, or upgrade the Lightsail instance disk size in the AWS Console.

---

## 4. No bus shows on the live map

1. Confirm the driver actually tapped **Start Trip** in `My Bus Tracker` (the bus only appears during a `RUNNING` trip).
2. In the Admin Portal (`https://project-success.pages.dev`), open **Dashboard** and check the route chip:
   - `NOT_STARTED_LATE`: driver hasn't started the trip.
   - `SIGNAL_LOST`: driver's phone stopped sending GPS pings for more than 20 seconds (check mobile data / battery optimization / background location permission).
   - `NOT_RUNNING_TODAY`: check **Run dates** — today might be marked Off.
3. Check the API logs for errors:
   ```bash
   docker compose -f docker-compose.prod.yml -f docker-compose.push.yml logs --tail=100 backend \
     | grep -iE "location|ping|trip|ERROR"
   ```

---

## 5. Push notifications stop working

1. Confirm Firebase is enabled in backend startup logs:
   ```bash
   docker compose -f docker-compose.prod.yml -f docker-compose.push.yml logs backend \
     | grep -i "Push notifications" | tail -n 5
   ```
   Expected: `Push notifications enabled via Firebase Cloud Messaging`.
   If it says `disabled`, check that you started Docker with **both** `-f docker-compose.prod.yml -f docker-compose.push.yml` and that `FIREBASE_CREDENTIALS_FILE` is set in `.env` pointing to the readable JSON file outside the repo.
2. Check for FCM send failures:
   ```bash
   docker compose -f docker-compose.prod.yml -f docker-compose.push.yml logs backend \
     | grep -iE "push|fcm|firebase" | tail -n 20
   ```
3. On a test phone (debug build or Demo College account), open **Notifications** in `My College Bus` and tap **Send test notification** (limit: 3 per hour). Make sure Android notification permission is enabled for the app.

---

## 6. Restore a backup

Always test restores on a temporary database first if unsure. For a real restore:

1. Download the `.dump` file you want from your S3/R2 `backups/` folder (or pick one from `~/backups/postgres/`).
2. Verify it is readable before touching Postgres:
   ```bash
   docker compose -f docker-compose.prod.yml -f docker-compose.push.yml exec -T postgres \
     pg_restore --list < /path/to/mybus_YYYY-MM-DD.dump | head -n 20
   ```
3. Stop only `backend` so no writes occur during restore:
   ```bash
   docker compose -f docker-compose.prod.yml -f docker-compose.push.yml stop backend
   ```
4. Restore into Postgres (replace `mybus` if your `DB_USER`/`DB_NAME` differ):
   ```bash
   docker compose -f docker-compose.prod.yml -f docker-compose.push.yml exec -T postgres \
     pg_restore -U mybus -d mybus --clean --if-exists --no-owner --no-acl \
     < /path/to/mybus_YYYY-MM-DD.dump
   ```
5. Start `backend` again and verify `/healthz`:
   ```bash
   docker compose -f docker-compose.prod.yml -f docker-compose.push.yml up -d --no-deps backend
   curl -fsS https://api.16.4.153.101.sslip.io/healthz; echo ""
   ```

---

## 7. Roll back a bad deploy

Never roll back the database just to undo a bad backend release.

```bash
cd ~/Project-Success
git log --oneline -n 5          # pick the previous good commit hash
git checkout <GOOD_COMMIT_HASH>
docker compose -f docker-compose.prod.yml -f docker-compose.push.yml build backend
docker compose -f docker-compose.prod.yml -f docker-compose.push.yml up -d --no-deps backend
docker compose -f docker-compose.prod.yml -f docker-compose.push.yml logs -f --tail=80 backend
```

Once verified healthy, check `/healthz` returns `UP`.

---

## 8. Rotate secrets (`OWNER_PASSWORD`, `JWT_SECRET`, map key)

### `OWNER_PASSWORD`
1. Sign in to the Admin Portal as Owner, open **Password** in the top bar, and set a new strong password (12+ characters). All older sessions are signed out automatically.
2. Update `OWNER_PASSWORD` in `~/Project-Success/.env` so it stays in sync (do not print the file).

### `JWT_SECRET`
1. Generate a new 64-byte base64 secret:
   ```bash
   openssl rand -base64 64 | tr -d '\n'; echo ""
   ```
2. Replace `JWT_SECRET=` in `~/Project-Success/.env`.
3. Restart only `backend`:
   ```bash
   docker compose -f docker-compose.prod.yml -f docker-compose.push.yml up -d --no-deps backend
   ```
   **Note:** rotating `JWT_SECRET` immediately signs out all students, drivers, and admins until they sign in again.

### Map key (`VITE_MAP_KEY` / `EXPO_PUBLIC_MAP_KEY`)
1. Open the MapTiler Cloud dashboard → **API keys** → create a new key with HTTP origin/domain restrictions (`https://project-success.pages.dev`).
2. Update `VITE_MAP_KEY` in Cloudflare Pages → **Settings → Environment variables** and trigger a redeploy of the Admin Portal.
3. Update `EXPO_PUBLIC_MAP_KEY` in your local/EAS mobile build config for the next app release.
4. Once the new sites/apps are live, delete the old key in MapTiler.

---

## 9. AWS Support (if Lightsail itself is unreachable)

If SSH, HTTPS, and the Lightsail browser console all fail at once:
1. Check **AWS Health Dashboard** (`https://health.aws.amazon.com/`) for `ap-south-1` (Mumbai) incidents.
2. Open the **AWS Lightsail Console** (`ap-south-1`) → select `mybus-production` → try **Reboot** only if the instance is completely unresponsive.
3. To open a support ticket, go to **AWS Support Center** (`https://console.aws.amazon.com/support/home`) → **Create case**:
   - Choose **Account and billing** (free on all AWS plans) or **Technical support** (if on a paid Developer/Business plan).
   - Include: region (`ap-south-1`), instance name (`mybus-production`), static IP (`16.4.153.101`), and the exact UTC time the outage started.
   - Never attach `.env`, passwords, or Firebase key files to a support ticket.


## Announcements & Learned Arrival Times Operations

### New Tables & Migrations
- `V13__announcements.sql`: `announcement` table + `student.notify_announcements` (`DEFAULT TRUE`).
- `V14__stop_arrival_learned_eta.sql`: `stop_arrival.scheduled_time TIME` + `idx_stop_arrival_arrived_at`.

### Quick Verification Checks
- Auth config endpoint:
  ```bash
  curl -fsS https://<api-host>/api/v1/auth/config
  ```
  Verify `googleEnabled` is `true` once `GOOGLE_CLIENT_IDS` is set, and `otpEnabled` matches whether `SPRING_MAIL_USERNAME` is configured.
- Rate limit & dedup keys in Redis:
  - `announcement:rate:<adminId>` (TTL 1h, limit 5)
  - `push:announcement:<announcementId>` (TTL 30d, prevents duplicate fan-out)
  - `eta:typical:<routeId>:<tripType>` (TTL 15m, cached learned arrivals)

### New / Relevant Environment Variables
- `GOOGLE_CLIENT_IDS`: comma-separated OAuth client IDs for Android and Web Google sign-in.
- `SPRING_MAIL_USERNAME`: SMTP user; leave empty if mail is not configured so student web hides email-OTP cleanly.
- `APP_RETENTION_LOCATION_DAYS`: default `30`.
- `APP_RETENTION_STOP_ARRIVAL_DAYS`: default `120`.
