# Unify

**Jobs, community services, and practical guidance for life in Finland.**

Unify brings a public landing page, personal dashboard, Jobs, AI, and community platforms into one application. People can browse first and sign in when they want to post, save items, join activities, or contact a listing author.

The app uses the supplied Unify logo and a shared blue, white, and mint design. The interface is built for phones first, with wider layouts for desktop screens.

## What you can do

| Service             | Implemented behavior                                                                                                                                                                           |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Jobs & gigs         | Search and filter the published jobs snapshot, sort deadlines, paginate, bookmark jobs in the browser, and open the original advert. Community gigs have their own posting platform.           |
| Inbox & connections | Send message requests, accept or decline, exchange private messages, manage blocks, and report a specific message. Existing listing conversations are also accessible from Inbox. |
| Notifications | Follow new replies, likes/upvotes, messages, activity joins, and listing-request updates. Read alerts individually or mark all read. |
| Housing Help        | Publish housing posts, browse by city, save posts, reply publicly, and send private requests to an author.                                                                                     |
| Student Forums      | Create discussions, write threaded replies, edit or remove your replies, upvote/downvote posts and replies, and sort by newest or top voted.                                                   |
| Buy & Sell          | Publish second-hand listings with prices, search by city/keyword, save items, and contact authors through private requests.                                                                    |
| Clubs & Activities  | Publish dated activities, view details, join or leave through account-backed RSVPs, and use member-only activity group chats.                                                                                  |
| Freecycle           | Offer items for free and contact the author. The backend enforces a zero price.                                                                                                                |
| Student Rentals     | Publish equipment with daily prices, request dates, accept/decline/cancel requests, and exchange private messages. Accepted overlapping dates are rejected.                                    |
| Health & essentials | Open official starting points for healthcare, benefits, registration, tax, transport, and life in Finland.                                                                                     |
| UnifyAI             | Ask questions in chat or through supported browser voice input. The assistant can retrieve relevant active public community posts and published jobs, with source links.                       |
| My studies          | Explore an authenticated academic preview with example schedules, classroom locations, grades, and ECTS totals. Ask study questions through chat or voice. No university account is connected. |

Community transactions are arranged between participants. Unify does not process payments, create rental contracts, or submit job applications. It also does not verify that a community listing or employer is legitimate.

## The public site and dashboard

The landing page introduces the services and connects directly to their platforms. The dashboard includes an overview, service navigation, saved community posts, your own posts, private requests, profile settings, and sign-out. Administrators configured privately can review reports and hide reported posts.

Public content displays the author's chosen name. Email addresses and password hashes are not included in public post responses. Requests and their follow-up conversations are visible only to the two participants. Users can report posts or replies for review.

Saved community posts are stored against the signed-in account. Job bookmarks remain in the current browser and are separate from saved community posts; they do not automatically sync across devices.

## Accounts

Email accounts use verification before login. Password recovery uses expiring, single-use links and revokes older sessions after a reset. Login, writes, and messaging have rate limits. Server-side checks enforce ownership and CSRF/origin protection.

Google sign-in uses a server authorization-code flow with state validation and PKCE. The button is disabled until the server has its own Google client ID and secret. Live sign-in, profile creation, and session persistence were verified with the Team Unify account on 3 December 2026. Google still lists the app as Testing; public release remains pending.

Signed-in UnifyAI conversations are saved to the owner's account and can be reopened from History on another visit. Guests can chat without saving. See [chat history setup and privacy boundaries](docs/chat-history.md) before upgrading an existing deployment.

## Inbox and community updates

Find verified members in Connections, including people who have not posted. Send an optional-note request; acceptance enables personal chat. Manage incoming and sent requests separately, withdraw requests or remove connections. Profile offers optional photos, discovery controls and opt-in university/city sharing. Activity hosts and people who have joined share a group conversation, with access revoked on leaving. Inbox separates Personal, Groups and Listings, with conversation search. Non-forum posts support likes; forums retain upvotes/downvotes. Post authors can edit or delete from their cards, with a confirmation before deletion.

The mobile Inbox switches between list and chat views, keeps in-page drafts while switching, and leaves room for the composer. Notifications update in the application while it is open. New connection requests can also email the recipient, with an opt-out under My account > Email notifications and duplicate/rate protection. Other alerts remain in-app; push notifications are not implemented. Private messages are stored on the server and are excluded from AI context. Blocking and selected-message reporting are available.

See [Inbox, notification behavior and database migration](docs/inbox-notifications.md) for deployment, permissions, limits, retention boundaries and test coverage. Import the additive social migration on older installations, then the one-time network upgrade before deploying this backend on an existing cPanel database.

## UnifyAI

The welcome message and starter cards rotate across fresh visits and new conversations. Idle suggestions can refresh without making AI requests; users can pause them. Suggestions do not change while someone is typing, focusing a starter card, or reading an active conversation.

General AI chat uses a private server-side provider configuration. Public community data and selected job fields can provide context. The model receives no account profile, email, password, private request, or private-message records, and it has no database write access. Source links are generated from retrieved records rather than invented by the model.

AI responses can be incomplete or out of date. Check important information with official sources. Voice input and speech playback depend on browser support and permissions.

### Academic preview

My studies is a preview using example academic records. Both the dashboard and study-chat replies identify it as a preview and state that no university account is connected. Academic questions use a read-only PHP provider directly, without sending those records to the general AI service.

A live institution connection requires an authorized API and account-linking implementation. See [academic integration](docs/academic-integration.md). The app makes no competitor-replacement or university-partnership claims.

## Run locally

Requirements: Node.js 20.19+ and PHP 8.2+ with PDO SQLite, cURL, and sessions (GD is recommended for photo re-encoding; a bounded JPEG fallback supports hosts without it) for development. Production uses PDO MySQL and a configured mail service.

```text
node scripts/build.mjs
node scripts/package.mjs
node scripts/dev.mjs --portal
```

Open [the local portal](http://127.0.0.1:8082/). On this workspace the ignored local PHP runtime is available. If PHP is installed elsewhere, pass its absolute path with `--php`.

The development server creates private local configuration and an account/community SQLite database under `.local/`. Verification and recovery emails go to `.local/mail/` instead of being sent externally. Do not copy this development configuration, local mail, test accounts, or databases to production.

A fresh checkout has no provider credentials or existing jobs database. Configure those privately to enable general AI chat and the published jobs feed. Account/community features and academic previews can run locally without them.

To preview the two app previews separately, use `node scripts/dev.mjs`. The single-origin portal is the recommended deployment layout because accounts, Jobs, AI, and community share one session.

## Checks

```text
node scripts/check.mjs
node tests/integration.mjs
php tests/sources.php
```

Set `UNIFY_TEST_PHP` if the test runtime is elsewhere. The integration suite uses a disposable database, synthetic accounts, and a private local mail inbox. It makes no external email or AI calls.

The current suites cover 81 account/community/academic behaviors and seven jobs-reader/AI-context behaviors. Browser checks exercised the main local journeys, and a small live provider request verified database-grounded AI output. See [verification and its limits](docs/verification.md).

The credential comparison in `scripts/check.mjs` expects the original private configuration sources locally. They are intentionally absent from a clean GitHub checkout. Without them the check fails rather than claiming those credentials were compared.

## Deploy on cPanel

Run the build and package commands locally. Upload only the generated `public` directory to the chosen document root. Configure accounts, MySQL, email, Google, and AI outside that root.

The package includes the landing page at `/`, dashboard at `/dashboard.html`, Jobs at `/jobs/`, AI at `/ai/`, and the new credential-free PHP services at `/auth/`.

Follow [the cPanel deployment guide](docs/cpanel.md). The application is deployed at [Unify](https://unify.nirojgautam.com.np/). MariaDB community reads, the restored jobs feed, AI retrieval, and Google sign-in with one account have been checked on the host. Production email delivery and authenticated community actions still need live verification. Google public release also remains pending. See [verification notes](docs/verification.md) for the limits of these checks.

### Existing jobs collection

The jobs reader supports the existing database structure. The original collector was recovered from its separate private repository and its signed import service migrated to the new host. Its existing six-hour Actions schedule now targets that host. Quick runs add up to 25 qualifying jobs within a four-minute collection budget; they do not represent a complete crawl or an instant feed. Collector source, import credentials, raw snapshots, and configured services stay outside this public repository.

The existing hosted addresses are [UnifyJobs](https://unifyjobs.ghanti.org/) and [UnifyAI](https://unify.ghanti.org/). They do not automatically receive these local repository changes.

## Project structure

| Location        | Purpose                                                                                  |
| --------------- | ---------------------------------------------------------------------------------------- |
| `assets/brand/` | Supplied Unify logo                                                                      |
| `private/`      | Ignored legacy APIs, original configuration, hosting exports, and backups                |
| `shared/`       | Landing, account, and dashboard sources; common styles, icons, and browser helpers       |
| `server/`       | New credential-free PHP accounts, community, jobs-reader, AI, and academic-provider code |
| `scripts/`      | Shared-asset build, local preview, database initialization, checks, and cPanel packaging |
| `tests/`        | Disposable integration tests and source/retrieval tests                                  |
| `apps/jobs/`    | Jobs frontend source                                                                     |
| `apps/ai/`      | AI frontend source                                                                       |
| `docs/`         | Development, design, workflow, migration, deployment, and verification notes             |
| `.local/`       | Ignored configuration, local tools, mail, databases, and release packages                |

Edit shared sources first, then run `node scripts/build.mjs` to update the ignored local app previews. Generated previews are written to `.local/previews/` and are not committed. Do not edit them independently.

## Private files and attribution

Existing live API implementations, credentials, database exports, server configuration, and logs are preserved under the ignored `private/` folder. Local tools, previews, release packages, and the reference clone remain under the ignored `.local/` folder. New backend code is published without configured secrets. Review explicit staged paths and run the checks before every push.

The visual reference was [suprimkarki5585/Unify](https://github.com/suprimkarki5585/Unify). This implementation uses the user's supplied logo and newly written code; it does not connect to that repository's database or copy its application source. See [design notes](docs/design.md).

## More documentation

- [Development workflow](docs/development.md)
- [Application workflows](docs/workflows.md)
- [Server migration plan](docs/migration.md)
- [cPanel deployment](docs/cpanel.md)
- [Academic integration](docs/academic-integration.md)
- [Verification](docs/verification.md)
