CREATE TABLE device_token (
    id BIGSERIAL PRIMARY KEY,
    student_id BIGINT NOT NULL REFERENCES student(id) ON DELETE CASCADE,
    token VARCHAR(512) NOT NULL UNIQUE,
    platform VARCHAR(20) NOT NULL CHECK (platform IN ('ANDROID', 'IOS', 'WEB')),
    app_version VARCHAR(40),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_device_token_student ON device_token (student_id);

ALTER TABLE student
    ADD COLUMN notify_started BOOLEAN NOT NULL DEFAULT TRUE,
    ADD COLUMN notify_near BOOLEAN NOT NULL DEFAULT TRUE,
    ADD COLUMN notify_not_running BOOLEAN NOT NULL DEFAULT TRUE;
