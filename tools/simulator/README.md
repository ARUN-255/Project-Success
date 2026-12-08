# MyBus Demo Driver Simulator

Simulates a real driver app against the MyBus backend (`POST /api/v1/trips/start`, `POST /api/v1/locations/driver-ping` every 3s, and `POST /api/v1/trips/{id}/end`) using the route's road polyline from `GET /api/v1/routes/{id}/path?trip=MORNING|EVENING`.

Safety guard: refuses to run against any route that does not belong to **Demo College**, and never prints tokens or secrets.

## Authentication

Choose one method via environment variables (no secrets in code or CLI flags):

- **From your laptop (Driver Login):**
  ```bash
  export DEMO_DRIVER_LOGIN_ID=demodriver
  export DEMO_DRIVER_PASSWORD="<demo-driver-password>"