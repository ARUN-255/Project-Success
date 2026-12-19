-- V12: Add token_version for instant JWT session revocation across student, driver, and admin accounts.
-- Existing tokens issued without a 'tv' claim are treated as version 0 so no users are logged out on deploy.

ALTER TABLE student ADD COLUMN token_version INTEGER NOT NULL DEFAULT 0;
ALTER TABLE driver  ADD COLUMN token_version INTEGER NOT NULL DEFAULT 0;
ALTER TABLE admin   ADD COLUMN token_version INTEGER NOT NULL DEFAULT 0;
