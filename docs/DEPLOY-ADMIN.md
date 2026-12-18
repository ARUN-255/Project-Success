# Deploy My Bus Admin to Cloudflare Pages

This guide deploys the **My Bus Admin** React + Vite app to Cloudflare Pages.

## 1. Create the Cloudflare Pages project

1. Open the [Cloudflare Dashboard](https://dash.cloudflare.com/) and go to **Workers & Pages** -> **Create** -> **Pages** -> **Connect to Git**.
2. Select repository `ARUN-255/Project-Success` and branch `main`.
3. Configure the build settings:
   - **Root directory**: `My Bus Admin`
   - **Framework preset**: `Vite` (or `None`)
   - **Build command**: `npm run build`
   - **Build output directory**: `dist`

## 2. Configure build-time environment variables

In **Settings** -> **Variables and Secrets** (for **Production**, and **Preview** if desired), add:

| Variable | Value | Notes |
| --- | --- | --- |
| `VITE_API_URL` | `https://api.16.4.153.101.sslip.io` | Backend API base URL (no trailing slash). Read at build time only. |
| `VITE_MAP_KEY` | `<your-maptiler-api-key>` | MapTiler key for RouteMap and LiveFleetMap. Read at build time only. |

Both `VITE_API_URL` and `VITE_MAP_KEY` are baked into the static bundle during `npm run build`. If you change either variable, trigger a new deployment.

## 3. Configure SPA routing and security headers

The build automatically copies these files from `My Bus Admin/public/` into `dist/`:

- `public/_redirects`: routes all paths to `/index.html` with HTTP `200` so client-side routes work on refresh.
- `public/_headers`: applies `X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options`, `Permissions-Policy`, and `Content-Security-Policy` (allowing `'self'`, `https://api.16.4.153.101.sslip.io`, `https://api.maptiler.com`, `data:`, `blob:`, `worker-src 'self' blob:`, and Google Fonts `https://fonts.googleapis.com` / `https://fonts.gstatic.com`).

## 4. Update backend `CORS_ALLOWED_ORIGINS`

After your first deploy, copy the exact Cloudflare Pages URL (for example, `https://my-bus-admin.pages.dev`, or your custom domain if configured) with **no trailing slash**.

On the backend server, add that exact origin to `CORS_ALLOWED_ORIGINS` in the production `.env` file (comma-separated if multiple origins are allowed):

```env
CORS_ALLOWED_ORIGINS=https://<your-pages-subdomain>.pages.dev
```

Then restart/recreate the backend container so the updated CORS origin takes effect.

## 5. Restrict your MapTiler API key

In the [MapTiler Cloud](https://cloud.maptiler.com/) dashboard:

1. Open your API key settings.
2. Under **Allowed HTTP origins**, add your exact deployed admin origin:
   - `https://<your-pages-subdomain>.pages.dev/*`
   - (and your custom domain, if any)
3. Save the restriction so the public build-time key cannot be abused from other sites.

## 6. Post-deploy verification

- Open the deployed URL directly and refresh on a nested route (e.g. `/routes`) — it should load cleanly without a 404.
- Open browser DevTools -> **Console** and **Network** — confirm there are no CSP violations, CORS errors, or failed MapTiler tile requests.
- Verify response headers include `Content-Security-Policy`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, and `Permissions-Policy`.
