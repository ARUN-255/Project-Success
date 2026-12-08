# MyBus Demo Driver Simulator

Simulates a real driver app against the MyBus backend (`POST /api/v1/trips/start`, `POST /api/v1/locations/driver-ping` every 3s, and `POST /api/v1/trips/{id}/end`) using the route's road polyline from `GET /api/v1/routes/{id}/path?trip=MORNING|EVENING`.

Safety guard: refuses to run against any route that does not belong to **Demo College**, and never prints tokens or secrets.

---

## End-to-End Workflow: Retime → Run Simulator → Open Student App

### 1. Retime DEMO routes (on the Lightsail server)
Run this one-line command on the Lightsail server (`deploy` user) before simulating so stop times and today's `run_schedule` window start 2 minutes from now (25 km/h with 30s stop pauses; never touches non-DEMO routes). Press `Ctrl + C` after `Retime complete` appears:

```bash
cd ~/Project-Success
docker compose -f docker-compose.prod.yml run --rm --no-deps \
  -e SPRING_PROFILES_ACTIVE=prod,seed backend --retime-demo --start=now+2m