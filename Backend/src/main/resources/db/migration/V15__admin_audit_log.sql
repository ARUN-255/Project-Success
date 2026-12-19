CREATE TABLE admin_audit_log (
    id          BIGSERIAL PRIMARY KEY,
    admin_id    BIGINT REFERENCES admin(id) ON DELETE SET NULL,
    action_type VARCHAR(64) NOT NULL,
    target_type VARCHAR(64) NOT NULL,
    target_id   BIGINT,
    college_id  BIGINT REFERENCES college(id) ON DELETE SET NULL,
    description VARCHAR(500) NOT NULL,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_admin_audit_log_created_at ON admin_audit_log (created_at DESC);
CREATE INDEX idx_admin_audit_log_admin_id ON admin_audit_log (admin_id, created_at DESC);
CREATE INDEX idx_admin_audit_log_college_id ON admin_audit_log (college_id, created_at DESC);
