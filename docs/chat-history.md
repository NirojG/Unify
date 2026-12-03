# Account-owned AI conversations

Signed-in UnifyAI conversations are saved in the application's database. History is available from the AI header on phones and from the sidebar on larger screens. New chat starts a separate conversation; it does not erase existing conversations. Returning users can reopen a saved conversation and continue it. Guest chats are not saved to an account, and earlier unsaved browser-only chats cannot be recovered.

A short notice below the composer explains account saving and how to reopen History. The message describes saved transcripts, not permanent model memory. Practical suggestion cards and topic chips change on visits and through the existing welcome refresh controls. Academic-preview chips remain at the end of the topic row.

The saved record contains the user's messages, assistant replies, the initial question as a short title, timestamps, categories, suggested questions and source links. Only the authenticated owner can list, read or continue a conversation. There is no public history endpoint or administrator history browser. History is not stored in localStorage. Conversation IDs in the URL do not grant access by themselves.

`server/chat.php` checks ownership before reading context or contacting the provider. Signed-in context comes from the owner's saved messages, not caller-supplied history. Only the latest six messages (up to 1,000 characters each) are sent as previous context. The existing provider, CSRF/origin checks and rate/daily limits remain in use. Academic replies remain a labelled preview without a university connection.

Each successful user/assistant pair is committed in one database transaction. A temporary per-conversation lock prevents overlapping turns; failures release the lock without saving a partial pair. A request that finishes after the browser times out may still be saved; the interface directs users to reopen History before retrying. Each conversation is limited to 200 messages and each account to 1,000 conversations. Lists are paginated in batches of 20. Conversation deletion/export and automatic retention cleanup are not implemented; saved history remains until managed by the operator. Backups and operator database access must be protected like other private account data.

## Deploy an existing database

Import the two additive `CREATE TABLE IF NOT EXISTS` statements for `unify_ai_threads` and `unify_ai_messages` from `server/schema.sql` into the existing Unify database before uploading the new backend. On MySQL/MariaDB, then run `server/mysql-chat-upgrade.sql` to ensure both tables use `utf8mb4` rather than inheriting an older host default such as Latin-1. The conversion preserves records and enables Unicode messages and emoji. These statements do not change existing users, community records or jobs. The runtime database user needs only its existing SELECT/INSERT/UPDATE/DELETE privileges. Do not grant it schema-changing privileges. On a local or CLI-managed deployment, `scripts/init-db.php` creates tables with UTF-8 on MySQL and creates the owner/history index idempotently; existing installations still need the upgrade SQL once.

Deploy `server/chat.php`, `server/index.php`, `server/lib.php` and `server/assistant.php` together, then the built frontend. Credentials remain in the private configuration outside the document root. No AI key, OAuth secret, database password or conversation content belongs in GitHub or the deployment archive.

## Verification

The integration suite checks private ownership for reads and continuation, guest restrictions, list pagination validation, saved source metadata, complete-turn persistence, failed-turn cleanup, continuing an existing conversation, and restoration from a separate signed-in session. Academic-preview replies provide deterministic coverage without external provider calls. Run `node tests/integration.mjs` and the normal source checks before deployment. Live provider-backed continuation and target-host database behavior require browser verification after the migration.

For supported GPT-OSS models, provider requests use a strict JSON schema, low reasoning effort and a 2,048-token completion budget to leave room for the visible answer. Other configured models retain JSON object mode. These settings follow [Groq's structured output documentation](https://console.groq.com/docs/structured-outputs) and [reasoning guidance](https://console.groq.com/docs/reasoning). Provider failures log only HTTP status and a validated error code; prompts, replies and credentials are not logged.
