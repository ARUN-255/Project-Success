CREATE TABLE announcement (
    id BIGSERIAL PRIMARY KEY,
    college_id BIGINT NOT NULL REFERENCES college(id) ON DELETE CASCADE,
    route_id BIGINT REFERENCES route(id) ON DELETE CASCADE,
    title VARCHAR(80) NOT NULL,
    body VARCHAR(500) NOT NULL,
    title_ta VARCHAR(80),
    body_ta VARCHAR(500),
    severity VARCHAR(16) NOT NULL CHECK (severity IN ('INFO', 'WARNING')),
    created_by BIGINT NOT NULL REFERENCES admin(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    expires_at TIMESTAMPTZ NOT NULL
);

CREATE INDEX idx_announcement_college_created ON announcement (college_id, created_at DESC);
CREATE INDEX idx_announcement_college_expires ON announcement (college_id, expires_at DESC);
CREATE INDEX idx_announcement_route ON announcement (route_id);

ALTER TABLE student
    ADD COLUMN notify_announcements BOOLEAN NOT NULL DEFAULT TRUE;
