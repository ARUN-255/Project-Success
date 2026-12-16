# Observability Guide

## 1. Public Health Check (`/healthz`)
- **URL:** `https://api.16.4.153.101.sslip.io/healthz`
- Point your external uptime monitor (for example, UptimeRobot) at this URL with a 1-5 minute interval expecting HTTP `200` and `{"status":"UP"}`.
- Caddy proxies `/healthz` exclusively to `backend:8081/actuator/health` (`show-details: never`). All other `/actuator/**` paths remain unreachable from the internet, and port `8081` is never published to the host.

## 2. Scraping Metrics with Grafana Alloy (Grafana Cloud Free Tier)
Prometheus and Grafana are **not** installed on the 2 GB Lightsail server. Instead, `docker-compose.prod.yml` includes an optional `alloy` service under the `monitoring` profile (off by default).

1. Create a free Grafana Cloud stack and copy your **Prometheus Remote Write URL**, **Instance ID / Username**, and an **API Token** with `metrics:write`.
2. Add these to `.env` on the server:
   - `GRAFANA_PROM_URL=https://prometheus-prod-XX.grafana.net/api/prom/push`
   - `GRAFANA_PROM_USER=123456`
   - `GRAFANA_API_KEY=glc_...`
3. Start Alloy only when you want metrics shipped (`observability/alloy.river`, capped at `128m` RAM):
   `docker compose -f docker-compose.prod.yml --profile monitoring up -d alloy`

## 3. Metrics Reference
Default Spring Boot / Micrometer metrics enabled (`application="mybus"` tag on all series):
- **JVM:** `jvm_memory_used_bytes`, `jvm_gc_pause_seconds_*`, `jvm_threads_live_threads`
- **HTTP server:** `http_server_requests_seconds_*`
- **HikariCP:** `hikaricp_connections_active`, `hikaricp_connections_pending`, `hikaricp_connections_max`
- **Redis (Lettuce):** `lettuce_command_*`

Custom business metrics (low-cardinality tags only):
- `mybus.trips.started` (Counter, tag `reason`: `driver`)
- `mybus.trips.ended` (Counter, tag `reason`: `driver`, `admin`, `started_before_today`, `auto_hard_cap`, `auto_no_ping`, `auto_redis_fallback`, `auto`)
- `mybus.trips.active` (Gauge — currently `RUNNING` trips)
- `mybus.location.pings` (Counter, tags `source`: `driver`/`student`, `result`: `accepted` or safeguard reason)
- `mybus.ors.requests` (Timer, tag `result`) and `mybus.ors.requests.total` (Counter, tag `result`)

## 4. Five Starter Alerts (PromQL)
1. **Backend Down (2m):** `up{job="mybus_backend"} == 0`
2. **p95 HTTP Latency > 1s (5m):** `histogram_quantile(0.95, sum(rate(http_server_requests_seconds_bucket{application="mybus"}[5m])) by (le)) > 1`
3. **5xx Error Rate > 2% (5m):** `sum(rate(http_server_requests_seconds_count{application="mybus",status=~"5.."}[5m])) / sum(rate(http_server_requests_seconds_count{application="mybus"}[5m])) > 0.02`
4. **Active Trips Zero During Morning Window (UTC 02:00-04:00):** `mybus_trips_active{application="mybus"} == 0 and on() (hour() >= 2 and hour() < 4)`
5. **DB Pool Near Limit (> 85% for 5m):** `hikaricp_connections_active{application="mybus"} / hikaricp_connections_max{application="mybus"} > 0.85`
