# Backend Deployment & Rollback Runbook

Repeatable, safe deployment procedure for the live backend stack (`docker-compose.prod.yml`).

**Safety rules**
- Never run `docker compose down -v`, `docker volume rm/prune`, `docker system prune`, or `DROP`/`TRUNCATE`/`DELETE` SQL on production.
- Never restart `postgres` or `redis` during a routine backend deploy.
- Never print `.env` contents, passwords, JWT secrets, API keys, or service-account JSON in terminal logs or reports.

---

## 1. Confirm the current stack is healthy

```bash
cd ~/Project-Success
docker compose -f docker-compose.prod.yml -f docker-compose.push.yml ps
curl -fsS https://api.16.4.153.101.sslip.io/healthz
echo ""
```

Record the current commit so you can roll back cleanly if needed:

```bash
git rev-parse --short HEAD
```

---

## 2. Back up `.env` and PostgreSQL outside the repo

Create a private backup folder outside the repository:

```bash
BACKUP_DIR="$HOME/backups/manual_$(TZ=Asia/Kolkata date +%Y-%m-%d_%H-%M-%S)"
mkdir -p "$BACKUP_DIR"
chmod 700 "$BACKUP_DIR"

# 1) Private copy of .env (path only — do not print its contents)
cp .env "$BACKUP_DIR/.env.backup"
chmod 600 "$BACKUP_DIR/.env.backup"

# 2) Custom-format compressed Postgres dump
DB_USER=$(grep -E '^DB_USER=' .env | cut -d= -f2- || true)
DB_NAME=$(grep -E '^DB_NAME=' .env | cut -d= -f2- || true)
DB_USER="${DB_USER:-mybus}"
DB_NAME="${DB_NAME:-mybus}"

DUMP_FILE="$BACKUP_DIR/mybus_$(TZ=Asia/Kolkata date +%Y-%m-%d_%H-%M-%S).dump"
docker compose -f docker-compose.prod.yml -f docker-compose.push.yml exec -T postgres \
  pg_dump -U "$DB_USER" -d "$DB_NAME" -Fc --no-owner --no-acl > "$DUMP_FILE"
chmod 600 "$DUMP_FILE"

# 3) Verify non-empty and readable TOC
ls -lh "$BACKUP_DIR"
docker compose -f docker-compose.prod.yml -f docker-compose.push.yml exec -T postgres \
  pg_restore --list < "$DUMP_FILE" | head -n 20
```

Do not continue unless the dump file is non-empty and `pg_restore --list` prints valid table/migration entries.

---

## 3. Pull, rebuild, and restart only `backend`

If switching from an older local edit of `docker-compose.prod.yml`, reset it first with `git checkout docker-compose.prod.yml`.

```bash
PREV_COMMIT=$(git rev-parse HEAD)
git pull --ff-only origin main
docker compose -f docker-compose.prod.yml -f docker-compose.push.yml build backend
docker compose -f docker-compose.prod.yml -f docker-compose.push.yml up -d --no-deps backend
```

Watch the logs until Flyway reports migrations applied through the latest version (for example, `V8`) and Spring Boot reports started:

```bash
docker compose -f docker-compose.prod.yml -f docker-compose.push.yml logs -f --tail=100 backend
```

Verify health:

```bash
docker compose -f docker-compose.prod.yml -f docker-compose.push.yml ps backend
curl -fsS https://api.16.4.153.101.sslip.io/healthz
echo ""
```

---

## 4. Verify CORS for the admin site

Confirm `https://project-success.pages.dev` is listed in `CORS_ALLOWED_ORIGINS` (keep all existing entries; edit `.env` without printing the full file), restart only `backend` if changed, and verify the preflight response:

```bash
curl -i -X OPTIONS https://api.16.4.153.101.sslip.io/api/v1/auth/admin/login \
  -H "Origin: https://project-success.pages.dev" \
  -H "Access-Control-Request-Method: POST"
```

Expected: `HTTP/2 200` with `access-control-allow-origin: https://project-success.pages.dev`.

---

## 5. Smoke-check the admin portal

Open `https://project-success.pages.dev` and verify with the demo admin account:
1. Login succeeds.
2. **Buses** loads cleanly.
3. **Routes and stops** renders stops and the map path.
4. **Run dates**: save one day and reload to confirm persistence.
5. **Dashboard**: start a simulated trip (`tools/simulator/simulate.py`) for the demo route and confirm the bus appears on the live map and status chips.
6. **Requests** and **Trip log** load without errors.

---

## 6. Test-data cleanup (dry run only)

See `scripts/README.md`. Never pass `--confirm` until you have reviewed the printed counts:

```bash
docker compose -f docker-compose.prod.yml -f docker-compose.push.yml run --rm --no-deps backend \
  --spring.profiles.active=prod,seed \
  --spring.main.web-application-type=none \
  --cleanup-test-data \
  --colleges="Load Test College,Gmail Test College"
```

---

## 7. Rollback (if the new backend fails to start)

Do not touch the database during a backend rollback:

```bash
git checkout "$PREV_COMMIT"
docker compose -f docker-compose.prod.yml -f docker-compose.push.yml build backend
docker compose -f docker-compose.prod.yml -f docker-compose.push.yml up -d --no-deps backend
docker compose -f docker-compose.prod.yml -f docker-compose.push.yml logs -f --tail=100 backend
```

If `.env` was modified and needs restoring:

```bash
cp "$BACKUP_DIR/.env.backup" .env
chmod 600 .env
docker compose -f docker-compose.prod.yml -f docker-compose.push.yml up -d --no-deps backend
```
