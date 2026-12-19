# Capacity & Load-Test Guide (`ARUN-255/Project-Success`)

> **Important:** The load test in `scripts/loadtest/live-load.js` is **local-only** and refuses non-localhost URLs unless `--i-know-this-is-prod` is explicitly passed. Never run load tests against the live Lightsail server (`16.4.153.101`).

## Traffic Math (Analytical Estimate)

| Workload | Students | Drivers | Student Poll Rate | Driver Ping Rate | Total Sustained RPS |
| :--- | ---: | ---: | ---: | ---: | ---: |
| **Baseline pilot (600 students)** | 600 | 40 | ~1 req / 3 s (~200 RPS) | ~1 ping / 3 s (~13.3 RPS) | **~213 RPS** |
| **Growth target (2,000 students)** | 2,000 | 100 | ~1 req / 3 s (~667 RPS) | ~1 ping / 3 s (~33.3 RPS) | **~700 RPS** |

Daily `location_ping` row growth at **40 buses** pinging every **3 seconds** for **4 active hours/day** (2 hr morning + 2 hr evening):
- `40 buses × 1,200 pings/hr × 4 hr = ~192,000 rows/day`
- Over **30 days** (`LOCATION_RETENTION_DAYS=30`): **~5.76 million rows** (kept bounded by `LocationRetentionJob` running nightly at 03:30 IST).

## Local Run Command (2 GB Container Budget)

Start the local stack with production-like memory limits and push disabled (fake/no-op sender because `FIREBASE_CREDENTIALS_FILE` is unset):

```bash
docker compose up -d postgres redis
# Start backend with FIREBASE_CREDENTIALS_FILE= (blank -> NoOpPushSender) and -Xmx768m
cd scripts/loadtest
BASE_URL=http://localhost:8080 \
ROUTE_ID=1 \
TRIP_ID=1 \
STUDENT_TOKEN="<local-student-jwt>" \
DRIVER_TOKEN="<local-driver-jwt>" \
./run-local.sh
```

During the 5-minute run, collect metrics from Actuator (`http://localhost:8081/actuator/metrics`):
- `hikaricp.connections.active` / `hikaricp.connections.pending`
- `jvm.memory.used` (area=heap)
- `process.cpu.usage`

## Measured Results (Fill After Local Docker Run)

*Not yet executed in this sandbox (no Docker runtime or k6 binary available).*

| Metric | Measured Value (600 students + 40 drivers, 5 min, 2 GB budget) |
| :--- | :--- |
| Student poll p50 / p95 / p99 | _Pending local run_ |
| Driver ping p50 / p95 / p99 | _Pending local run_ |
| Error rate (`http_req_failed`) | _Pending local run_ |
| Peak Hikari active / pending connections | _Pending local run_ |
| Peak JVM heap used | _Pending local run_ |
| Peak CPU usage | _Pending local run_ |

## Lightsail Plan Sizing Guidance (Preliminary — Confirm With Measured Run)

| Plan | Specs | 600 Concurrent Students + 40 Drivers | 2,000 Concurrent Students + 100 Drivers |
| :--- | :--- | :--- | :--- |
| **2 GB RAM** | 1–2 vCPU | **Tight / Minimum viable** — Spring Boot (`~768 MB` heap) + Postgres 16 + Redis 7 + Caddy fit, but GC pauses or Postgres cache pressure can spike p99 during morning rush and nightly backups. | **Not recommended** — insufficient headroom for connection pools, OS page cache, and peak TLS traffic. |
| **4 GB RAM** | 2 vCPU | **Recommended** — comfortable heap + Postgres shared buffers + Redis + backup headroom without swapping. | **Possible with tuning** — requires Redis caching of live reads, tuned Tomcat/Hikari pools, and measured verification. |
| **8 GB RAM** | 2–4 vCPU | Over-provisioned for a single college pilot. | **Recommended** — gives generous Postgres buffer cache for 30-day retention + low-latency peak polling + backup headroom. |

## Honest Limits of a Laptop Load Test
- Loopback networking hides real mobile RTT, packet loss, cellular reconnect bursts, and TLS termination overhead in Caddy.
- Laptop CPUs and NVMe SSDs are typically much faster than Lightsail burstable vCPUs and EBS-backed disks, so expect higher real-world p95/p99 latency and slower batch deletes in production.
- Multi-college concurrent spikes (many buses starting simultaneously + FCM pushes enabled) add async thread-pool and outbound network load not exercised with `NoOpPushSender`.
