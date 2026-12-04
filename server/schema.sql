-- Import into a new account/community database, not the existing jobs database.
CREATE TABLE IF NOT EXISTS unify_users (
 id VARCHAR(32) PRIMARY KEY,
 email VARCHAR(254) NOT NULL UNIQUE,
 name VARCHAR(80) NOT NULL,
 password_hash VARCHAR(255) NULL,
 google_sub VARCHAR(255) NULL UNIQUE,
 verified INTEGER NOT NULL DEFAULT 0,
 session_version INTEGER NOT NULL DEFAULT 1,
 university VARCHAR(120) NOT NULL DEFAULT '',
 city VARCHAR(80) NOT NULL DEFAULT '',
 created_at BIGINT NOT NULL
);
CREATE TABLE IF NOT EXISTS unify_auth_tokens (
 token_hash VARCHAR(64) PRIMARY KEY,
 user_id VARCHAR(32) NOT NULL,
 purpose VARCHAR(16) NOT NULL,
 expires_at BIGINT NOT NULL,
 used INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS unify_auth_limits (
 bucket VARCHAR(64) PRIMARY KEY,
 hits INTEGER NOT NULL,
 expires_at BIGINT NOT NULL
);
CREATE TABLE IF NOT EXISTS unify_posts (
 id VARCHAR(32) PRIMARY KEY,
 owner_id VARCHAR(32) NOT NULL,
 kind VARCHAR(16) NOT NULL,
 title VARCHAR(120) NOT NULL,
 body TEXT NOT NULL,
 city VARCHAR(80) NOT NULL DEFAULT '',
 price_cents INTEGER NOT NULL DEFAULT 0,
 event_at VARCHAR(20) NOT NULL DEFAULT '',
 state VARCHAR(16) NOT NULL DEFAULT 'active',
 created_at BIGINT NOT NULL,
 updated_at BIGINT NOT NULL
);
CREATE TABLE IF NOT EXISTS unify_comments (
 id VARCHAR(32) PRIMARY KEY,
 post_id VARCHAR(32) NOT NULL,
 user_id VARCHAR(32) NOT NULL,
 body TEXT NOT NULL,
 created_at BIGINT NOT NULL,
 parent_id VARCHAR(32) NOT NULL DEFAULT '',
 updated_at BIGINT NOT NULL DEFAULT 0,
 deleted INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS unify_saves (
 post_id VARCHAR(32) NOT NULL,
 user_id VARCHAR(32) NOT NULL,
 PRIMARY KEY(post_id,user_id)
);
CREATE TABLE IF NOT EXISTS unify_rsvps (
 post_id VARCHAR(32) NOT NULL,
 user_id VARCHAR(32) NOT NULL,
 PRIMARY KEY(post_id,user_id)
);
CREATE TABLE IF NOT EXISTS unify_requests (
 id VARCHAR(32) PRIMARY KEY,
 post_id VARCHAR(32) NOT NULL,
 user_id VARCHAR(32) NOT NULL,
 message TEXT NOT NULL,
 start_date VARCHAR(10) NOT NULL DEFAULT '',
 end_date VARCHAR(10) NOT NULL DEFAULT '',
 state VARCHAR(16) NOT NULL DEFAULT 'pending',
 created_at BIGINT NOT NULL
);
CREATE TABLE IF NOT EXISTS unify_reports (
 post_id VARCHAR(32) NOT NULL,
 user_id VARCHAR(32) NOT NULL,
 reason VARCHAR(500) NOT NULL,
 created_at BIGINT NOT NULL,
 PRIMARY KEY(post_id,user_id)
);
CREATE TABLE IF NOT EXISTS unify_request_messages (
 id VARCHAR(32) PRIMARY KEY,
 request_id VARCHAR(32) NOT NULL,
 user_id VARCHAR(32) NOT NULL,
 body TEXT NOT NULL,
 created_at BIGINT NOT NULL
);
CREATE TABLE IF NOT EXISTS unify_post_votes (
 post_id VARCHAR(32) NOT NULL,
 user_id VARCHAR(32) NOT NULL,
 value INTEGER NOT NULL,
 PRIMARY KEY(post_id,user_id)
);
CREATE TABLE IF NOT EXISTS unify_comment_votes (
 comment_id VARCHAR(32) NOT NULL,
 user_id VARCHAR(32) NOT NULL,
 value INTEGER NOT NULL,
 PRIMARY KEY(comment_id,user_id)
);
CREATE TABLE IF NOT EXISTS unify_ai_threads (
 id VARCHAR(32) PRIMARY KEY,
 user_id VARCHAR(32) NOT NULL,
 title VARCHAR(240) NOT NULL,
 created_at BIGINT NOT NULL,
 updated_at BIGINT NOT NULL,
 busy_until BIGINT NOT NULL DEFAULT 0,
 UNIQUE(user_id,id)
);
CREATE TABLE IF NOT EXISTS unify_ai_messages (
 thread_id VARCHAR(32) NOT NULL,
 sequence_no INTEGER NOT NULL,
 sender VARCHAR(16) NOT NULL,
 body TEXT NOT NULL,
 metadata TEXT NOT NULL,
 created_at BIGINT NOT NULL,
 PRIMARY KEY(thread_id,sequence_no)
);

CREATE TABLE IF NOT EXISTS unify_conversations (
 id VARCHAR(32) PRIMARY KEY,
 kind VARCHAR(16) NOT NULL,
 request_note VARCHAR(2000) NOT NULL DEFAULT '',
 pair_key VARCHAR(80) NOT NULL UNIQUE,
 post_id VARCHAR(32) NOT NULL DEFAULT '',
 requester_id VARCHAR(32) NOT NULL,
 recipient_id VARCHAR(32) NOT NULL DEFAULT '',
 state VARCHAR(16) NOT NULL DEFAULT 'pending',
 created_at BIGINT NOT NULL,
 updated_at BIGINT NOT NULL
);
CREATE TABLE IF NOT EXISTS unify_social_messages (
 id VARCHAR(32) PRIMARY KEY,
 client_id VARCHAR(32) NULL,
 thread_id VARCHAR(32) NOT NULL,
 sequence_no INTEGER NOT NULL,
 user_id VARCHAR(32) NOT NULL,
 body TEXT NOT NULL,
 created_at BIGINT NOT NULL,
 UNIQUE(thread_id,sequence_no)
);
CREATE TABLE IF NOT EXISTS unify_social_reads (
 thread_id VARCHAR(32) NOT NULL,
 user_id VARCHAR(32) NOT NULL,
 last_sequence INTEGER NOT NULL DEFAULT 0,
 PRIMARY KEY(thread_id,user_id)
);
CREATE TABLE IF NOT EXISTS unify_blocks (
 user_id VARCHAR(32) NOT NULL,
 blocked_id VARCHAR(32) NOT NULL,
 created_at BIGINT NOT NULL,
 PRIMARY KEY(user_id,blocked_id)
);
CREATE TABLE IF NOT EXISTS unify_notifications (
 id VARCHAR(32) PRIMARY KEY,
 user_id VARCHAR(32) NOT NULL,
 actor_id VARCHAR(32) NOT NULL,
 event_key VARCHAR(100) NOT NULL,
 revision BIGINT NOT NULL DEFAULT 1,
 kind VARCHAR(32) NOT NULL,
 target_id VARCHAR(32) NOT NULL,
 title VARCHAR(160) NOT NULL,
 created_at BIGINT NOT NULL,
 read_at BIGINT NOT NULL DEFAULT 0,
 UNIQUE(user_id,event_key)
);
CREATE TABLE IF NOT EXISTS unify_message_reports (
 id VARCHAR(32) PRIMARY KEY,
 reporter_id VARCHAR(32) NOT NULL,
 message_id VARCHAR(32) NOT NULL,
 reason VARCHAR(500) NOT NULL,
 created_at BIGINT NOT NULL,
 resolved_at BIGINT NOT NULL DEFAULT 0,
 UNIQUE(reporter_id,message_id)
);

CREATE TABLE IF NOT EXISTS unify_network_settings (
 user_id VARCHAR(32) PRIMARY KEY,
 discoverable INTEGER NOT NULL DEFAULT 1,
 show_university INTEGER NOT NULL DEFAULT 0,
 show_city INTEGER NOT NULL DEFAULT 0,
 email_requests INTEGER NOT NULL DEFAULT 1,
 updated_at BIGINT NOT NULL
);
CREATE TABLE IF NOT EXISTS unify_connection_mail (
 sender_id VARCHAR(32) NOT NULL,
 recipient_id VARCHAR(32) NOT NULL,
 attempted_at BIGINT NOT NULL,
 PRIMARY KEY(sender_id,recipient_id)
);
CREATE TABLE IF NOT EXISTS unify_profile_photos (
 user_id VARCHAR(32) PRIMARY KEY,
 content MEDIUMBLOB NOT NULL,
 updated_at BIGINT NOT NULL
);
