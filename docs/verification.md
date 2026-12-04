# Verification

## Automated checks

`node tests/integration.mjs` starts a temporary local PHP server against a disposable SQLite database and private file-based mail inbox. It currently verifies 222 account, community, forum, request, academic-preview, and private AI history behaviors. Test dates are relative to the execution date.

Coverage includes email verification, single-use recovery links, session revocation, CSRF/origin checks, account ownership, rate limits, posts, private requests and follow-up messages, saved posts, RSVPs, overlapping rental dates, moderation, threaded replies, per-account voting, reply editing/removal, nesting limits, and authenticated academic previews.

Run the jobs-reader and AI retrieval checks with PHP and PDO SQLite:

```text
php tests/sources.php
```

Those seven checks cover safe job URLs, expiry filtering, quick additions, public-field selection, relevance ranking, hidden-content exclusion, and exclusion of profile/email data from AI context.

`node scripts/check.mjs` checks JavaScript/PHP syntax, duplicate HTML IDs, outdated product copy, common credential patterns, and exact matches against the private credentials in the local export. It does not print those credentials. On another checkout, private comparison sources must be provided locally or the comparison check will fail rather than claim they were reviewed.

Set `UNIFY_TEST_PHP` to a PHP executable when the ignored local Windows runtime is not installed. PHP needs PDO SQLite for integration checks. On Windows, the tests load the extensions from that runtime's `ext` directory.

## Browser checks

The local single-origin portal was exercised with a separate demonstration account: landing page to login, persistent post creation, nested forum replies, post voting, post closure, jobs navigation, restored job results, browser bookmarks, academic overview and chat, AI responses, and source links opening the correct community post. Account screens and jobs layouts were checked at phone width; the landing page and AI were also measured at a 320-pixel viewport without horizontal overflow.

The rotating AI welcome and starter cards were checked manually and across the full automatic refresh interval. Pause/resume controls were checked through the interface. Actual microphone recording was not exercised; browser speech support remains device-dependent.

## Live AI check

A small request using the existing privately stored provider credential returned a response grounded in clearly labelled local demonstration content with a community source link. No provider key was published. Academic-preview responses are checked without external AI calls.

## Limits

Google sign-in was verified on the live host with one account, as described below; this does not establish public availability for other accounts. Local verification emails go to a private test inbox, so production mail delivery remains a staging check. Automated integration tests use SQLite; broader target-host MySQL/MariaDB and Apache/cPanel behavior still requires live verification. Browser speech support and microphone permissions vary by browser and device.

The academic integration is an example-data preview, not a live university connection.

## cPanel checks on 3 December 2026

- Imported 12 application tables into MariaDB and restored the separate jobs tables without drop-table or database-selection statements.
- Configured PHP 8.3 for the Unify backend directory while preserving the hosting account's default for other sites.
- Verified live community reads and 75 published job opportunities.
- Verified a real AI response retrieving a Rovaniemi job and its original source link from the live jobs database.
- Migrated private configuration outside the website root and restricted the configured PHP files to owner-only access.
- Checked the signed import endpoint: GET rejected with 405, a valid signed non-publishing probe reached validation with 422, and reuse of its nonce was rejected with 409. No job snapshot was replaced by these probes.
- Recovered the private collector, passed 49 offline tests, and checked the migrated workflow YAML, endpoint settings, permissions, and unchanged six-hour schedule.
- Configured the Google web client with the live callback, storing credentials only in ignored local configuration and the server's private configuration outside the website root. Confirmed the uploaded file has owner-only `0600` permissions.
- Verified the live Google account chooser and consent screen request only `openid email profile`. After the owner approved consent, the Team Unify account reached the dashboard and account profile; its signed-in session survived a page reload.
- Confirmed Google still lists the app as Testing and disables publishing until branding configuration is completed. Homepage and privacy-policy links are currently empty. Public Google sign-in release and testing with a separate account remain pending.
- Added the two AI conversation tables on the live host. Corrected their inherited Latin-1 encoding to `utf8mb4`, preserving the existing messages.
- Verified a provider-backed saved conversation, reopening after reload, continuation with an emoji in the user's message, and restoration of the resulting messages and community source link after another reload. Cross-account restrictions and separate-session restoration passed the local integration suite.
- Checked the live saved-chat notice, simpler profile form, header sign-out, rotating practical suggestions with academic chips last, and revised landing-page wording. Actual device and screen-reader testing remains outstanding.

Still to verify: an Actions run publishing to the relocated host, real email delivery and recovery, public Google sign-in with a separate account, and authenticated community operations with separate live accounts. Local integration tests do not establish that these production paths have passed.

## Compact service chat and post deletion, 3 December 2026

- Passed 114 account/community integration checks and the 7 jobs-reader/context checks. Syntax, HTML IDs, product copy, and secret scans passed. The integration suite uses a disposable local SQLite database, with no external provider or email calls.
- Checked compact chat on desktop and a 390-pixel browser viewport. A selected local advert populated an editable question; closing/reopening retained its draft and the Jobs search filter. Browser logs showed no errors in that flow.
- Checked the mobile delete confirmation and its initial Keep post focus. Cancelling preserved the post. Integration checks exercised actual deletion, ownership denial, closed posts, saved results, cancelled requests, and read-only request messages.
- Pushed four implementation commits using the existing repository identity. Deployed the focused public-file archive through cPanel File Manager without uploading credentials or replacing private configuration or hosting handlers.
- Live testing caught an advert's shift schedule incorrectly triggering academic preview. Added routing regressions and deployed the correction separately. A subsequent live provider response explained the selected job; the panel's full-chat link opened the saved conversation and restored both messages.
- The first attempt after updating the backend encountered a changed-session warning. Reloading established the current account session; the next request and saved-history restoration succeeded. Existing session-change protection remains enabled.
- Confirmed the live dashboard includes the compact launcher and delete confirmation markup. No existing live posts were deleted. Actual deletion and foreign-account rejection were verified locally; a multi-account live community test remains outstanding.

The assistant still uses a bounded public-advert excerpt and existing public-source retrieval, not private account-wide engagement. Retrieved related sources may be broader than the selected advert. Saved job bookmarks remain browser-local. The university connection remains a preview.

## Inbox and notification release

- Passed 180 account/community/social integration checks against a disposable SQLite database, plus 7 jobs-reader/context checks. Syntax, HTML IDs and credential scans passed for 19 scripts and 13 PHP files.
- Local browser checks verified reviewing/accepting an introduction, sending a message, notification history, blocking/unblocking, reported-message disclosure, and activity-chat entry. The 390-pixel viewport showed a dedicated conversation view, usable composer, Inbox back control and restored in-page drafts after switching.
- Verified cross-tab local sign-out: an already open Inbox cleared its private content and displayed the sign-in gate after the account session changed. Restored the synthetic local account afterward.
- Imported six additive tables and three indexes into the live Unify database through cPanel phpMyAdmin; the UI reported 9 successful queries. The new tables explicitly use utf8mb4. Existing records, private configurations and runtime database grants were preserved.
- Deployed the focused public-file archive through cPanel File Manager, then the small session/navigation follow-up. No local test database, credentials, private messages or legacy API secrets were included.
- Live Inbox and Notifications read successfully without browser console errors. Opened the existing Football activity's group as its owner, verifying live creation/membership checks and the group composer. Checked the phone view and back navigation on that live group. No test messages were sent to other live users and no existing posts were changed.
- A real incoming activity join produced an unread live notification during final verification. Earlier interactions were not backfilled.
- Multi-account acceptance/sending/blocking and private-report authorization were exercised locally. A full multi-account live messaging exchange, physical-device keyboard/screen-reader testing, automated retention and production load testing remain outstanding. This release uses visible-page polling, not push delivery.

## AI conversation sidebar update

- Passed 185 account/community/social integration checks, including owner-scoped title search, empty matches, literal SQL wildcard handling and search input limits. The 13 reply-formatting checks and standard syntax/secret scans passed.
- Replaced the marketing-first AI sidebar and separate history pop-up with one shared conversation list, docked on desktop or moved into a native phone/embedded-chat drawer. Added date groups, title search, active selection, New chat and a compact current-conversation title.
- Local browser checks verified switching without page reload, preserving existing/new-chat drafts, browser Back restoration, title filtering, Escape dismissal, desktop collapse and responsive drawer layout at 390 pixels. Also restored a saved conversation inside the Jobs AI panel.
- Deployed the focused AI frontend and chat-list backend update through cPanel File Manager. No database migration or credential changes were required. Live history loaded, title search returned matching results, and a saved conversation restored its two messages. Checked the live mobile drawer and compact toolbar.
- Visual viewport sizing and safe-area handling were implemented for mobile keyboards; actual hardware keyboards, phone browser differences and screen readers still require physical-device checks. Drafts remain in page memory only and are cleared on account change or reload.

## Connections release, 4 December 2026

The disposable SQLite integration suite passes 222 checks, including verified-member discovery, privacy defaults and opt-out, shared-field search, literal wildcard escaping, optional connection notes, crossed requests, withdrawal, acceptance, removal and read-only history, message retry deduplication, notification filters/revisions, validated photo processing and blocked/unauthenticated avatar access. AI plain-text normalization passes 13 checks. Syntax checks cover 23 JavaScript scripts and 15 PHP files, with 74 publishable files reviewed for credentials and common secret patterns.

Browser checks at phone width verified no document overflow, Connections cards, removal confirmation, reconnect/withdraw UI, sending and restoring a local personal conversation, group separation and notification filters. These used synthetic local data. Physical keyboards, assistive technology and multi-user load remain untested. Live deployment checks are recorded separately.

The shared-host JPEG fallback passes the full integration suite with GD deliberately disabled (224 checks), plus 12 image-format checks covering baseline/progressive decoding after sanitization, metadata removal, truncated markers, invalid segment lengths, trailing data, dimensions and non-JPEG rejection. GD remains the preferred server decoder when installed. The fallback processes only browser-cropped square JPEGs and is not an arbitrary image decoder.

The browser photo flow was also verified on the existing local server without GD: crop preview, save, authenticated 256-pixel image load and reload persistence all passed using a synthetic local account and the supplied logo as a fixture.

Four integration checks verify built-in service answers for Connections, Inbox, Notifications and profile photos without provider calls. These return exact UI steps, omit unrelated listing sources and do not read private social data.

## Live Connections deployment, 4 December 2026

The six-query additive network migration completed successfully in the existing Unify MariaDB database through phpMyAdmin. Focused code/assets were uploaded and extracted through cPanel File Manager. Private configuration, runtime database grants, the backend PHP handler and the account's default PHP 7.4 version were preserved.

Live signed-in checks verified member discovery with hidden university/city defaults, Personal/Groups separation, the existing Football activity entry, notification filters, profile privacy defaults and enabled photo selection. PHP GD was unavailable in the backend despite its selected extension profile, so the tested JPEG fallback was deployed; no global PHP-version change was made. Real member messages, connection requests and profile photos were not changed for testing. Photo save/load persistence was exercised locally with synthetic data rather than by replacing a real member's photo.

A live AI how-to request initially invented interest filters. The follow-up correction routes common service questions to exact built-in instructions. Repeating the live question confirmed the actual Find people, Sent, Requests, My connections and Inbox > Personal flow, with no unrelated listing sources. The browser reported no JavaScript errors during these checks. This verifies the release's observed behavior, not multi-user load, physical mobile keyboards or all hosting failure modes.

## Compact AI navigation, 4 December 2026

The floating assistant no longer shows the generic reassurance row or header subtitle. Its accuracy note names UnifyAI and refers to relevant sources. Embedded mode hides account, sign-out and dashboard/jobs footer navigation while preserving History, New chat and the parent Open full chat action. Non-fragment links in embedded replies or history open a separate tab with opener isolation; in-page chat anchors remain local. The full AI page keeps its normal navigation.

Local browser checks restored an existing conversation through compact History, opened its academic source in a separate dashboard tab, and confirmed the underlying housing route and selected chat remained unchanged. Closing/reopening preserved the chat. The compact layout was visually checked at 390-pixel phone width. Syntax/credential checks and 13 AI plain-text checks passed. No backend or database changes were required.

## Connection-request emails, 4 December 2026

The integration suite passes 238 checks. New coverage verifies recipient-only local mail, private-content exclusion, request/settings links, duplicate and withdraw/resend suppression, opt-out persistence across older privacy forms, continued in-app alerts, recipient hourly limits and graceful transport failure. A missing local mail directory simulates failure; no external mail is sent by the suite.

Browser checks verified saving and reloading the email preference and following the request link while signed out, then returning to the incoming Requests tab after email/password login. Existing mail transport and credentials are reused. PHP mail acceptance is not proof of inbox delivery; production delivery needs an actual recipient check.

## Student-focused landing copy, 5 December 2026

Rewrote the landing page around students finding their way through life in Finland and meeting students across universities. Copy addresses all students without separate audience labels or institutional partnership claims. Service cards, AI explanation, onboarding, FAQs, page title and description use concrete examples and preserve the academic-preview boundary. The hero supporting line reads: "Keep your posts, saved finds and conversations in one place."

Only text, page metadata and the hero's descriptive accessibility label changed. Existing markup, classes, stylesheet references and link destinations were compared with the previous source and preserved. Desktop and phone screenshots were reviewed; 390- and 320-pixel viewport checks showed no document overflow. Existing syntax, HTML ID, product-copy and credential checks passed. No backend, account or database changes were needed.
