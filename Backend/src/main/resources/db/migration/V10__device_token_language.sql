ALTER TABLE device_token
    ADD COLUMN language VARCHAR(8) NOT NULL DEFAULT 'en'
    CHECK (language IN ('en', 'ta'));
