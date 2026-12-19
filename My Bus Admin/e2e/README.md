# Admin Portal E2E Smoke Tests (Playwright)

Runs against a **local** seeded stack (never run against production).

## 1. Start the local backend + seeded demo college
From the repo root:
```bash
docker compose up -d postgres redis
cd Backend
./mvnw spring-boot:run -Dspring-boot.run.profiles=seed
```
(Seed credentials come from your local `.env` — never commit passwords.)

## 2. Start the admin dev server
```bash
cd "My Bus Admin"
npm run dev
```

## 3. Run Playwright
```bash
cd "My Bus Admin"
npm install -D @playwright/test
npx playwright install chromium

ADMIN_URL=http://localhost:5173 \
API_URL=http://localhost:8080 \
E2E_ADMIN_EMAIL=<demo-admin-email> \
E2E_ADMIN_PASSWORD=<demo-admin-password> \
npx playwright test
```

In CI, the `admin-e2e` job runs with `continue-on-error: true` so flakiness can be observed without blocking deploys.
