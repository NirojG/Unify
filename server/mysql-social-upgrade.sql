-- Additive Unify Inbox and notification tables. Import into the existing Unify database.

CREATE TABLE IF NOT EXISTS unify_conversations (
 id VARCHAR(32) PRIMARY KEY,
 kind VARCHAR(16) NOT NULL,
 pair_key VARCHAR(80) NOT NULL UNIQUE,
 post_id VARCHAR(32) NOT NULL DEFAULT '',
 requester_id VARCHAR(32) NOT NULL,
 recipient_id VARCHAR(32) NOT NULL DEFAULT '',
 state VARCHAR(16) NOT NULL DEFAULT 'pending',
 created_at BIGINT NOT NULL,
 updated_at BIGINT NOT NULL
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE TABLE IF NOT EXISTS unify_social_messages (
 id VARCHAR(32) PRIMARY KEY,
 thread_id VARCHAR(32) NOT NULL,
 sequence_no INTEGER NOT NULL,
 user_id VARCHAR(32) NOT NULL,
 body TEXT NOT NULL,
 created_at BIGINT NOT NULL,
 UNIQUE(thread_id,sequence_no)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE TABLE IF NOT EXISTS unify_social_reads (
 thread_id VARCHAR(32) NOT NULL,
 user_id VARCHAR(32) NOT NULL,
 last_sequence INTEGER NOT NULL DEFAULT 0,
 PRIMARY KEY(thread_id,user_id)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE TABLE IF NOT EXISTS unify_blocks (
 user_id VARCHAR(32) NOT NULL,
 blocked_id VARCHAR(32) NOT NULL,
 created_at BIGINT NOT NULL,
 PRIMARY KEY(user_id,blocked_id)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE TABLE IF NOT EXISTS unify_notifications (
 id VARCHAR(32) PRIMARY KEY,
 user_id VARCHAR(32) NOT NULL,
 actor_id VARCHAR(32) NOT NULL,
 event_key VARCHAR(100) NOT NULL,
 kind VARCHAR(32) NOT NULL,
 target_id VARCHAR(32) NOT NULL,
 title VARCHAR(160) NOT NULL,
 created_at BIGINT NOT NULL,
 read_at BIGINT NOT NULL DEFAULT 0,
 UNIQUE(user_id,event_key)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE TABLE IF NOT EXISTS unify_message_reports (
 id VARCHAR(32) PRIMARY KEY,
 reporter_id VARCHAR(32) NOT NULL,
 message_id VARCHAR(32) NOT NULL,
 reason VARCHAR(500) NOT NULL,
 created_at BIGINT NOT NULL,
 resolved_at BIGINT NOT NULL DEFAULT 0,
 UNIQUE(reporter_id,message_id)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE INDEX unify_notifications_owner ON unify_notifications(user_id,read_at,created_at);
CREATE INDEX unify_conversations_sender ON unify_conversations(requester_id,updated_at);
CREATE INDEX unify_conversations_recipient ON unify_conversations(recipient_id,updated_at);
