# MyBus Backend

Spring Boot 4 / Java 17 REST API with PostgreSQL 16 (Flyway) and Redis 7.

## Route Editor API (ADMIN / OWNER)

All endpoints enforce college isolation (`assertCollegeAccess`). `ADMIN` users are scoped to their own college; `OWNER` users can access any college (passing `collegeId` when listing).

### 1. List routes (with optional inactive)
`GET /api/v1/routes?includeInactive=true`
- For `STUDENT` and `DRIVER`, `includeInactive` is ignored and only active routes are returned.
- Response: `[{ "id": 1, "busId": 2, "name": "R-01 Tambaram", "active": true }]`

### 2. Replace stops for one trip (`MORNING` or `EVENING`)
`PUT /api/v1/routes/{routeId}/stops?regeneratePath=false`
```json
{
  "tripType": "MORNING",
  "stops": [
    { "stopId": 10, "time": "07:15" },
    { "stopId": 11, "time": "07:35" },
    { "stopId": 12, "time": "08:00" }
  ]
}
```
Validation rules:
- At least 2 stops, no duplicate `stopId`, every stop must belong to the route's college.
- Times must be strictly increasing along the list order.
- Returns `409 Conflict` if the route has a `RUNNING` trip.
- Deletes that trip's `route_path` row, clears `distance_along_path_m`, evicts Redis stop/path caches, and removes `student_route_pref` rows for that trip whose stop is no longer on the list.
- Response:
```json
{
  "routeId": 1,
  "tripType": "MORNING",
  "stops": [
    {
      "stopId": 10,
      "stopName": "Tambaram",
      "latitude": 12.9249,
      "longitude": 80.1000,
      "sequenceOrder": 1,
      "morningTime": "07:15:00",
      "eveningTime": "07:15:00"
    }
  ],
  "affectedStudents": 2
}
```
- Optional `?regeneratePath=true` invokes the existing path generation service (subject to the hourly rate limit).

### 3. Update route metadata
`PATCH /api/v1/routes/{routeId}`
```json
{ "name": "R-01 Tambaram Express", "active": false }
```
Response: updated `RouteResponse`.

### 4. Update a stop (rename or move)
`PATCH /api/v1/routes/stops/{stopId}`
```json
{ "name": "Tambaram West", "latitude": 12.9255, "longitude": 80.1012 }
```
If `latitude` or `longitude` changes, all `route_path` rows for routes using that stop are deleted, `distance_along_path_m` is reset to `NULL`, and Redis stop/path caches are evicted.

### 5. Delete an unused stop
`DELETE /api/v1/routes/stops/{stopId}`
- Returns `204 No Content` if the stop is on no route.
- Returns `409 Conflict` naming the routes that still use it.
