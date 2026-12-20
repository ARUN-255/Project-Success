-- Separate table for admin/owner push notification tokens.
-- Kept separate from device_token (which has NOT NULL student_id FK) so student
-- push queries can never accidentally target admin devices and vice versa.
CREATE TABLE admin_device_token (
    id BIGSERIAL PRIMARY KEY,
    admin_id BIGINT NOT NULL REFERENCES admin(id) ON DELETE CASCADE,
    token VARCHAR(512) NOT NULL UNIQUE,
    platform VARCHAR(20) NOT NULL CHECK (platform IN ('ANDROID', 'IOS', 'WEB')),
    app_version VARCHAR(40),
    language VARCHAR(8) NOT NULL DEFAULT 'en',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_admin_device_token_admin ON admin_device_token (admin_id);
