# Inbox, connections and community notifications

## Using the services

Open **Connections** to browse or search verified members, including people who have not posted. Find people, My connections, Requests and Sent keep discovery and request decisions separate from chat. Names are discoverable by default; members can opt out in Profile. University and city remain hidden and unsearchable unless their owner enables sharing. Email addresses are never returned by the directory.

Send a connection request with an optional note. Only the recipient can accept or decline; the sender can withdraw it. Accepted connections can message each other. Removing a connection makes its existing chat read-only and requires a new accepted request to resume messaging. Declined senders wait seven days before requesting again. The recipient may initiate a new request sooner.

Open **Inbox** for Personal chats, Groups or Listings, each with search and pagination. Pending connection requests appear in Connections rather than the chat list.

The Inbox also lists existing housing, rental and other listing-request conversations. Their original request decisions and date handling stay available under Requests. They remain distinct from accepted personal connections.

An activity host can open **Group chat** from the activity card or details. People who join can open the same group and see its earlier messages. Membership is checked on every read and send. Leaving removes group-chat access. A closed activity's group is read-only; deleted or moderated activities do not expose their chat. Joining an activity therefore grants access to the existing group conversation, not just future messages.

On phones, the Inbox shows the conversation list first. Selecting a conversation opens a dedicated chat view with a back control and accessible composer. In-page drafts survive switching conversations but are not stored in localStorage. Reloading clears unsent drafts. Desktop layouts keep list and conversation side by side. The floating AI launcher is hidden in Inbox so it does not obscure Send.

## Notifications

The bell and Notifications page show unread alerts for new post replies, replies to comments, post likes/forum upvotes, comment upvotes, activity joins, listing requests and decisions, listing messages, connection requests and decisions, direct messages and activity group messages.

Non-forum posts support Like/Unlike; forums retain upvotes/downvotes. Self-interactions do not notify. Alerts group by event kind and target, so repeated interactions update one alert rather than creating duplicate rows. Grouped alerts show the latest actor rather than a full reaction history. Repeating an unchanged vote does not create another alert. Removing a vote does not erase the existing alert.

Alerts start when this release is installed; earlier replies and votes are not backfilled. Each alert can be opened or marked read, and Mark all read affects only the current account. A deleted source may no longer be available when an old alert is opened. Notifications are in-app only: this release does not send push notifications or notification emails.

## Privacy and moderation

Open Inbox views recheck the account on visibility changes, periodic refreshes and permission errors, clearing their private content when the account changes. Direct conversations require participant ownership; group conversations require current activity membership. IDs and URLs alone do not grant access. Private messages are stored on the server, are not end-to-end encrypted, and are not included in UnifyAI context or GitHub. Hosting/database operators remain responsible for protecting stored data and backups.

Block stops messages and new connection/listing requests between the two accounts. Existing listing conversations become read-only. Blocked senders' messages are hidden in direct/group views, and blocked actors do not appear in new alerts or people search. Blocking an activity host also restricts access to that host's group. Blocked accounts can be unblocked from Inbox.

A participant can report a specific incoming message with a reason. The confirmation text explains that the selected message and reason are shared with configured moderators. Moderators can review that reported message and mark the report reviewed; the moderation endpoint does not expose the rest of the private thread. This is report handling, not an automatic ban system. Messages, connections and notifications currently have no automated retention cleanup or user export/deletion feature. Set a retention policy before larger public growth.

## Backend and deployment

`server/social.php` and `server/network.php` implement the authenticated endpoints. The six new tables are `unify_conversations`, `unify_social_messages`, `unify_social_reads`, `unify_blocks`, `unify_notifications` and `unify_message_reports`. Private chat uses sequential per-thread message positions, separate from AI history. Messages are limited to 2,000 bytes; each conversation is capped at 10,000 messages. Reads return 50 messages with earlier/incremental pagination. Inbox and alerts return 30 rows per page. Listing conversations retain their existing 100-request listing limit.

Writes use database transactions and row locks for connection creation, decisions, blocking and sending. Existing account, session, CSRF and origin checks apply. Per-account access is limited to 600 social operations per 15 minutes; the shared IP allowance is 12,000 to accommodate shared networks. Sending allows 60 per account and 600 per IP in that window. Introductions and reports have lower limits. The interface polls an open conversation every 3 seconds and alerts/list updates about every 12 seconds while the document is visible. This works on shared cPanel hosting without a separate socket server; it is not instant delivery or a scale/load-test claim.

For an existing MariaDB database, import `server/mysql-social-upgrade.sql` into the Unify database **before** deploying the backend. It creates only the new tables and indexes, explicitly using `utf8mb4`. Existing records and private configuration are unchanged. Table creation is repeatable; the final index statements are intended for the initial upgrade only. A new/local installation uses `scripts/init-db.php` and `server/schema.sql`.

Deploy `social.php`, `community.php`, `index.php` and `lib.php` together, then the built dashboard and shared assets. Do not upload private credentials, the local preview database or test fixtures. No wider runtime database privileges are required. Rollback uses the previous frontend/backend package; keep the additive tables until their data has been reviewed rather than dropping them.

## Verification

`node tests/integration.mjs` covers direct consent, outsider denial, ownership, Unicode, pagination, unread handling, blocks/unblocks, declined-request reuse prevention, message reports/moderation, replies/likes, self-alert suppression, notification read ownership, and joining/leaving/closing/deleting activity groups. Long-history fixtures are inserted only into the disposable test database, so pagination tests do not depend on bypassing production message limits.

Browser checks use synthetic local accounts for acceptance, sending, blocking, report disclosure, notification history, activity chat entry, phone sizing and draft restoration. Physical phones, real mobile keyboards, assistive technology and multi-user load still need separate testing. Production checks must be recorded separately from local results.

## Connections and photo upgrade

Existing deployments with the social tables must import `server/mysql-network-upgrade.sql` once before the new backend. This additive migration creates `unify_network_settings` and `unify_profile_photos`, adds the request note, notification revision and message retry identifier, and creates the unique message retry index. It does not change runtime grants or remove existing records. Retrying a send with the same client identifier does not insert a duplicate message. Marking an individual notification read uses its revision so a newer update is not accidentally cleared.

Profile photos are optional. The browser crops to 256 pixels; PHP GD validates and re-encodes JPEG/PNG/WebP input to JPEG, removing original metadata. On hosts without GD, the server accepts only the browser-generated 256-by-256 JPEG, validates its bounded marker stream and removes EXIF, ICC, comments and trailing payloads. This fallback does not decode or resize arbitrary uploads; the browser performs the crop first. Only the processed photo is stored in the database. Original uploads are not retained. The avatar endpoint requires a verified session and respects blocks and discoverability. Initials remain the fallback. Removing a photo deletes its stored bytes; database backup retention remains the operator's responsibility. The fallback keeps profile photos available on shared hosts without GD. Unsupported or malformed input is rejected rather than stored.

UnifyAI receives a trusted guide to the services and their actual interaction rules. Common how-to questions about Connections, Inbox, Notifications and profile photos use built-in answers with the exact interface steps instead of asking the model to invent controls. It does not receive private chats, connections, notification history or profile settings, and cannot perform writes on a user's behalf.

## Connection-request email notifications

New connection requests also send a short transactional email to the recipient's verified account email unless they opt out in My account > Email notifications. The message contains a request-review link and a settings link; it does not include the sender's email, their name, the request note or any private message. The review link opens the Requests tab and requires sign-in. A fixed sessionStorage navigation hint preserves that destination through sign-in; it contains no account or request data.

Duplicate requests and crossed requests do not send another email. A sender/recipient pair can trigger at most one attempt in 24 hours, including withdraw/resend cycles. Each recipient is limited to five attempts per hour and twenty per day. Existing sender request limits still apply. The private mail ledger stores only account IDs and the last attempt timestamp, with no email bodies or addresses. Delivery is claimed transactionally before attempting mail; failures are logged without private details and do not roll back the request or in-app alert. There is no automatic delivery retry in this version, preventing uncertain mail submissions from being duplicated. Mail server acceptance does not guarantee inbox delivery.

Import `server/mysql-connection-email-upgrade.sql` once before deployment. It adds `email_requests` (enabled by default) and the deduplication ledger/index. The local initializer upgrades existing databases. Deploy `auth/lib.php`, `auth/network.php`, the dashboard and network asset together. No new mail credentials or broader runtime grants are required; the existing account-mail transport is reused. These notifications are for new connection requests, not private messages, likes or replies.
