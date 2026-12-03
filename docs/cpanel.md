# Deploying Unify on cPanel

The recommended layout uses one HTTPS domain. The landing page, accounts, dashboard, Jobs, and AI then share one origin and one sign-in session.

## Requirements

- PHP 8.2 or newer, with PDO MySQL, cURL, sessions, and a working CA certificate store.
- A MySQL or MariaDB database for accounts and community content.
- Access to the existing jobs database for the read-only jobs feed.
- HTTPS and working outbound email for verification and password recovery.
- A Google OAuth web client if you want to enable Google sign-in.
- A private Groq configuration if you want general AI chat. The academic preview does not require the external AI provider.

## Prepare the public files

From the repository checkout:

```text
node scripts/build.mjs
node scripts/check.mjs
node scripts/package.mjs
```

The package command prints a new directory under `.local/releases/`. Its `public` directory is the only directory intended for upload to the chosen document root. It contains:

```text
index.html          Public landing page
auth.html           Sign-in and recovery screens
dashboard.html      Accounts, community, and study overview
assets/             Shared styles, scripts, icons, and supplied logo
auth/               Credential-free PHP service code
jobs/               Jobs interface
ai/                 UnifyAI interface
.htaccess           Response headers and directory-listing protection
```

Database exports, existing live APIs, configuration, local mail, test accounts, and development tools are not packaged. Do not upload the workspace itself.

## Configure private services

1. Copy `server/config.example.php` to a private directory outside **all** web document roots. Set the actual HTTPS origin, database connection, sender address, and administrator email addresses there.
2. Set `UNIFY_AUTH_CONFIG` in the PHP environment to that file's absolute path. Some cPanel hosts allow Apache `SetEnv`; others require the host's PHP-FPM environment configuration. Confirm the value reaches PHP with your hosting provider rather than putting the configured file in the document root.
3. Use a new account/community database. Initialize it using the source checkout's CLI helper:

   ```sh
   UNIFY_AUTH_CONFIG=/home/ACCOUNT/private/unify-auth.php php scripts/init-db.php
   ```

   The command creates tables and indexes and applies additive reply-thread upgrades. Back up an existing database before an upgrade. It can be run again without dropping data. If shell access is unavailable, import `server/schema.sql` with phpMyAdmin for a new database; ask the host to run the migration helper when upgrading an existing one.

4. Configure a private jobs-reader file with `dsn`, `db_user`, and `db_password` for the jobs tables. Set `jobs_config` in the private account configuration to its path. A read-only database account is recommended where available. Jobs and community tables have distinct names and can also share the newly created Unify database. The reader does not import, update, or collect jobs.
5. Copy `server/ai-config.example.php` outside the document root, configure the provider key, and point `ai_config` at it. Set an appropriate daily request cap. Keep the key server-side.
6. Configure PHP email delivery and the sender's domain records through the host. Test actual receipt, including spam-folder behavior, before opening registration to users. File-based mail is restricted to the loopback development server and cannot be used in production.
7. Leave `allow_loopback_http` disabled in production. Enable cPanel's HTTPS enforcement for the chosen domain.

## Enable Google sign-in

Create an OAuth **web application** in your own Google Cloud project. Configure its consent screen and authorized redirect URI to exactly:

```text
https://YOUR-DOMAIN/auth/index.php?action=google-callback
```

Put its client ID and client secret only in the private account configuration. The sign-in button stays disabled until both are configured. The implementation uses the authorization-code flow, state validation, and PKCE. It does not automatically link an existing email/password account to a new Google identity based on an email match alone.

See [Google's web-server OAuth guide](https://developers.google.com/identity/protocols/oauth2/web-server).

## Preserve the jobs collection pipeline

The original collector and scheduler were recovered from a separate private repository. Its existing six-hour quick-collection workflow now targets the relocated server. The private import service validates HMAC signatures, timestamps, replay nonces, and job records before publishing additions. It remains outside this public package. Keep its configuration outside every document root and its shared signing key in Actions Secrets. Actions needs the import key, not database credentials. Verify one completed workflow run against the new host before retiring the old server.

If the account-wide PHP default is older than 8.2, use the host's supported per-directory handler for the Unify backend only. Do not change the default for unrelated sites. On the current CloudLinux host, a backend-local `.htaccess` selects PHP 8.3 and supplies the private configuration path through `SetEnv`. Verify this on the actual host; handler names and environment support vary. See [CloudLinux's directory handler instructions](https://cloudlinux.zendesk.com/hc/en-us/articles/115004537805-Different-PHP-versions-per-directories-using-mod-lsapi).

## Academic preview

`academic_provider` defaults to `preview`. It provides clearly labelled example schedules and grades to signed-in users. No university account is connected, and no university password is requested. See [academic integration](academic-integration.md) before implementing a real authorized provider.

## Verify before switching domains

Test email registration, verification, login, reset, logout, and Google sign-in with the real production configuration. Check all community services, private requests, rental-date conflicts, forum votes and replies, and moderation with two separate accounts. Confirm Jobs reads the expected database and AI responds without exposing provider errors. Check the packaged response headers on Apache and test the layout on actual mobile browsers.

Local verification uses SQLite. Production MySQL/MariaDB, cPanel mail delivery, Google credentials, and Apache headers require a staging check on the target host; local tests do not establish that those services are configured correctly.
