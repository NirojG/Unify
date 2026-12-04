-- Import once into the existing Unify database before deploying request emails.
ALTER TABLE unify_network_settings ADD COLUMN email_requests INTEGER NOT NULL DEFAULT 1;
CREATE TABLE IF NOT EXISTS unify_connection_mail (
 sender_id VARCHAR(32) NOT NULL,
 recipient_id VARCHAR(32) NOT NULL,
 attempted_at BIGINT NOT NULL,
 PRIMARY KEY(sender_id,recipient_id),
 INDEX unify_connection_mail_recipient(recipient_id,attempted_at)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
