ALTER TABLE stop_arrival
    ADD COLUMN IF NOT EXISTS scheduled_time TIME;

CREATE INDEX IF NOT EXISTS idx_stop_arrival_arrived_at ON stop_arrival (arrived_at);
