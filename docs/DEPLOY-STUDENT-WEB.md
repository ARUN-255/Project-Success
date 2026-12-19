# Deploy Student Web App (`My College Bus Web`)

Deploy the student PWA to a **second Cloudflare Pages project** so iPhone and laptop users can track buses in the browser without affecting the Admin Portal (`project-success.pages.dev`).

## 1. Create the Cloudflare Pages project
1. Open the Cloudflare Dashboard → **Workers & Pages → Create → Pages → Connect to Git**.
2. Select the repository: `ARUN-255/Project-Success` (`main` branch).
3. Configure build settings:
   - **Project name:** e.g. `my-college-bus` (gives `https://my-college-bus.pages.dev`)
   - **Root directory:** `My College Bus Web`
   - **Build command:** `npm run build`
   - **Build output directory:** `dist`

## 2. Environment variables (Cloudflare Pages → Settings → Environment variables)
Add these for **Production** (and Preview if desired):

| Variable | Value |
| --- | --- |
| `VITE_API_URL` | `https://api.16.4.153.101.sslip.io` |
| `VITE_MAP_KEY` | Your MapTiler API key (restricted to the new Pages origin) |
| `VITE_GOOGLE_CLIENT_ID` | The **Web application** OAuth Client ID from Google Cloud (never the client secret) |

Do **not** commit `.env` files or secrets to the repo.

## 3. Update backend CORS (`CORS_ALLOWED_ORIGINS`)
Once Cloudflare assigns the project URL (for example `https://my-college-bus.pages.dev`), add that exact origin (no trailing slash) to `CORS_ALLOWED_ORIGINS` in `~/Project-Success/.env` on the live server, comma-separated alongside the existing Admin Portal origin:

```env
CORS_ALLOWED_ORIGINS=https://project-success.pages.dev,https://my-college-bus.pages.dev
```

Also ensure `GOOGLE_CLIENT_IDS` in `.env` contains **both** the Android client ID and the new Web client ID, comma-separated:

```env
GOOGLE_CLIENT_IDS=<ANDROID_CLIENT_ID>,<WEB_CLIENT_ID>
```

Then restart **only** the backend container (never Postgres or Redis):

```bash
cd ~/Project-Success
docker compose -f docker-compose.prod.yml -f docker-compose.push.yml up -d --no-deps backend
```

## 4. Google Cloud OAuth Client (Web application)
1. Go to **Google Cloud Console → APIs & Services → Credentials → Create Credentials → OAuth client ID**.
2. Application type: **Web application**.
3. Under **Authorized JavaScript origins**, add the exact new Cloudflare Pages URL (no trailing slash):
   - `https://my-college-bus.pages.dev` (replace with your actual Pages URL)
   - For local testing, optionally also add `http://localhost:5173`.
4. Copy the **Client ID** (ends in `.apps.googleusercontent.com`) into Cloudflare Pages `VITE_GOOGLE_CLIENT_ID` and backend `GOOGLE_CLIENT_IDS`. Never share or store the Client Secret.

## 5. MapTiler Key Origin Restriction
Add the exact new Cloudflare Pages origin (`https://my-college-bus.pages.dev/*`) to your MapTiler API key's allowed HTTP referrers/origins.

## 6. Post-deploy verification
- Open the site on iPhone Safari and desktop Chrome.
- Confirm English ↔ தமிழ் switching persists across reloads.
- Confirm live map loads with no CSP errors in DevTools Console.
- Confirm Google sign-in and email OTP both work.
- Confirm `vite-plugin-pwa` registers the service worker and does **not** cache `/api/` responses.
- Note for iPhone students: live tracking, schedule, profile, and bug reports work directly in Safari; adding the site to the Home Screen (Share → Add to Home Screen) gives full-screen standalone launch.
