-- Run in the Unify application database after importing schema.sql.
-- Preserve saved messages while enabling Unicode names, replies and emoji.
ALTER TABLE unify_ai_threads CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
ALTER TABLE unify_ai_messages CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
