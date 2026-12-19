-- V11: Indexes supporting live location queries and nightly retention deletes.
--
-- Already covered by earlier migrations (not duplicated here):
--   * idx_ping_trip_time ON location_ping (trip_id, recorded_at DESC) from V1
--     covers findTopByTripIdOrderByRecordedAtDesc(tripId) and per-trip history ordering.
--   * uq_trip_running_route ON trip (route_id) WHERE status = 'RUNNING' from V2
--     already identifies running trips for the retention exclusion subquery.

-- Nightly retention job scans location_ping WHERE recorded_at < :cutoff in batches.
CREATE INDEX IF NOT EXISTS idx_ping_recorded_at ON location_ping (recorded_at);

-- Live fleet query findLatestByTripIds(tripIds) runs:
--   SELECT MAX(id) FROM location_ping WHERE trip_id IN (...) GROUP BY trip_id
-- A composite index on (trip_id, id DESC) allows an index-only lookup per trip.
CREATE INDEX IF NOT EXISTS idx_ping_trip_id_desc ON location_ping (trip_id, id DESC);
