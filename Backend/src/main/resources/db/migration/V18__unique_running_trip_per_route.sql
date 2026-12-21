CREATE UNIQUE INDEX IF NOT EXISTS uq_trip_running_per_route
    ON trip (route_id)
    WHERE status = 'RUNNING';
