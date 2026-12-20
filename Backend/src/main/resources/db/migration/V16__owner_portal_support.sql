ALTER TABLE college
    ADD COLUMN IF NOT EXISTS timezone VARCHAR(64) NOT NULL DEFAULT 'Asia/Kolkata',
    ADD COLUMN IF NOT EXISTS active BOOLEAN NOT NULL DEFAULT TRUE;

CREATE TABLE IF NOT EXISTS owner_invite_code (
    id                  BIGSERIAL PRIMARY KEY,
    code                VARCHAR(6) NOT NULL UNIQUE,
    created_by_admin_id BIGINT REFERENCES admin(id) ON DELETE SET NULL,
    expires_at          TIMESTAMPTZ NOT NULL,
    used_at             TIMESTAMPTZ,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS admin_access_request (
    id                  BIGSERIAL PRIMARY KEY,
    college_id          BIGINT NOT NULL REFERENCES college(id) ON DELETE CASCADE,
    email               VARCHAR(200) NOT NULL,
    name                VARCHAR(200) NOT NULL,
    password_hash       VARCHAR(255) NOT NULL,
    invite_code         VARCHAR(6) NOT NULL,
    status              VARCHAR(20) NOT NULL DEFAULT 'PENDING'
                            CHECK (status IN ('PENDING', 'APPROVED', 'DENIED')),
    reviewed_by_admin_id BIGINT REFERENCES admin(id) ON DELETE SET NULL,
    reviewed_at         TIMESTAMPTZ,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_admin_access_request_status
    ON admin_access_request (status, created_at DESC);
