ALTER TABLE route
    ADD COLUMN path_polyline TEXT,
    ADD COLUMN path_length_m INT,
    ADD COLUMN path_generated_at TIMESTAMPTZ;

ALTER TABLE route_stop
    ADD COLUMN distance_along_path_m INT;