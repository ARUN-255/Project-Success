ALTER TABLE route_stop
    ADD COLUMN trip_type VARCHAR(20) NOT NULL DEFAULT 'MORNING'
        CHECK (trip_type IN ('MORNING', 'EVENING'));

ALTER TABLE route_stop
    DROP CONSTRAINT IF EXISTS route_stop_route_id_sequence_order_key;

ALTER TABLE route_stop
    ADD CONSTRAINT route_stop_route_trip_seq_key UNIQUE (route_id, trip_type, sequence_order);

CREATE INDEX IF NOT EXISTS idx_route_stop_route_trip_seq
    ON route_stop (route_id, trip_type, sequence_order);

INSERT INTO route_stop (route_id, stop_id, trip_type, sequence_order, morning_time, evening_time, distance_along_path_m)
SELECT
    route_id,
    stop_id,
    'EVENING',
    ROW_NUMBER() OVER (PARTITION BY route_id ORDER BY sequence_order DESC),
    morning_time,
    evening_time,
    NULL
FROM route_stop
WHERE trip_type = 'MORNING';

CREATE TABLE route_path (
    id BIGSERIAL PRIMARY KEY,
    route_id BIGINT NOT NULL REFERENCES route(id) ON DELETE CASCADE,
    trip_type VARCHAR(20) NOT NULL CHECK (trip_type IN ('MORNING', 'EVENING')),
    path_polyline TEXT,
    path_length_m INT,
    path_generated_at TIMESTAMPTZ,
    UNIQUE (route_id, trip_type)
);

INSERT INTO route_path (route_id, trip_type, path_polyline, path_length_m, path_generated_at)
SELECT id, 'MORNING', path_polyline, path_length_m, path_generated_at
FROM route
WHERE path_polyline IS NOT NULL;

ALTER TABLE route
    DROP COLUMN IF EXISTS path_polyline,
    DROP COLUMN IF EXISTS path_length_m,
    DROP COLUMN IF EXISTS path_generated_at;