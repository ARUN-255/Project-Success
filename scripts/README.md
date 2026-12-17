# Server Maintenance Scripts

## Safe Test-Data Cleanup (Seed Profile)

The cleanup command runs under the `seed` Spring profile (`RouteSeedRunner` → `TestDataCleanupService`). It is **dry-run by default** and deletes nothing unless `--confirm` is explicitly passed.

Safety guards:
- Refuses to delete `Demo College` unless `--include-demo` is passed.
- Refuses to delete any college with trips, location pings, or bus requests in the last 7 days unless `--force` is passed.
- Deletes all dependent rows in one database transaction in foreign-key order (`location_ping` → `stop_arrival` → `bus_request` → `alert` → `trip` → `student_route_pref` → `route_path` → `route_stop` → `run_schedule` → `route` → `bus` → `stop` → `driver` → `student` → `admin` → `college`).

### 1. Dry run (recommended first)
```bash
sudo su - deploy
cd ~/Project-Success

docker compose -f docker-compose.prod.yml run --rm --no-deps backend \
  --spring.profiles.active=prod,seed \
  --spring.main.web-application-type=none \
  --cleanup-test-data \
  --colleges="Load Test College,Gmail Test College"
```

### 2. Real delete (after reviewing dry-run counts)
```bash
docker compose -f docker-compose.prod.yml run --rm --no-deps backend \
  --spring.profiles.active=prod,seed \
  --spring.main.web-application-type=none \
  --cleanup-test-data \
  --colleges="Load Test College,Gmail Test College" \
  --confirm
```

### 3. Optional override flags
- `--force` — override the 7-day recent-activity guard.
- `--include-demo` — allow deleting `Demo College` (never use in production unless intentionally retiring demo data).
