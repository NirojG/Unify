-- Additive Connections, profile photos and notification revisions. Import into the existing Unify database once.

CREATE TABLE IF NOT EXISTS unify_network_settings (
 user_id VARCHAR(32) PRIMARY KEY,
 discoverable INTEGER NOT NULL DEFAULT 1,
 show_university INTEGER NOT NULL DEFAULT 0,
 show_city INTEGER NOT NULL DEFAULT 0,
 updated_at BIGINT NOT NULL
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE TABLE IF NOT EXISTS unify_profile_photos (
 user_id VARCHAR(32) PRIMARY KEY,
 content MEDIUMBLOB NOT NULL,
 updated_at BIGINT NOT NULL
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE unify_notifications ADD COLUMN revision BIGINT NOT NULL DEFAULT 1;
ALTER TABLE unify_conversations ADD COLUMN request_note VARCHAR(2000) NOT NULL DEFAULT '';

ALTER TABLE unify_social_messages ADD COLUMN client_id VARCHAR(32) NULL;
CREATE UNIQUE INDEX unify_social_client ON unify_social_messages(user_id,client_id);
