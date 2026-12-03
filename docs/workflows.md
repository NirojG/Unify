# Application workflows

## UnifyJobs

The jobs interface displays collected opportunities and lets visitors search, filter, sort, paginate, and save jobs in their browser. Its assistant panel opens UnifyAI.

The public read-only jobs adapter reads the jobs tables. The recovered private collector uses GitHub Actions every six hours and sends signed HTTPS imports to the relocated host. Quick collection is limited to four minutes and 25 qualifying additions per run. It keeps the published full snapshot and skips already known jobs. Complete snapshot replacement remains a separately confirmed manual workflow. The new host's signature and replay checks passed; a completed Actions run against that host still needs verification.

## UnifyAI

The assistant sends a message through the new PHP service. General chat can retrieve active public community posts and published jobs before calling the privately configured AI provider. The service constructs source links from retrieved records. Provider credentials stay outside the repository. Academic questions use the authenticated academic provider directly; its current data is explicitly a preview.

## Current scope

The repository includes the new accounts, community, jobs-reader, AI, and academic-preview services without configured secrets. The package helper prepares a single-domain cPanel layout. It does not deploy automatically or enable scheduled jobs collection. See `docs/cpanel.md` for private configuration and staging checks.
