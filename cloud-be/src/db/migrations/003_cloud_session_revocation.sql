ALTER TABLE app_users
    ADD COLUMN session_epoch BIGINT NOT NULL DEFAULT 0
        CHECK (session_epoch >= 0);
