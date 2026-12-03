# Development and publishing

1. Make one coherent local change at a time.
2. Review `git status --short` and `git diff`.
3. Stage explicit reviewed paths, then inspect `git diff --cached` and `git diff --cached --name-only`.
4. Scan the staged content for credentials and private data. Ignore rules are a guardrail, not a secret detector; already tracked files remain tracked.
5. Run checks appropriate to the change. Use `node --check` for the jobs JavaScript; check the assistant's inline script syntax too. Validate PHP privately when backend changes are authorized.
6. Commit with a plain English verb-led subject describing that change, then push and verify the resulting GitHub files.

Keep frontend changes, backend changes, database migrations, and documentation in separate commits when each is independently meaningful. Keep tightly coupled assets together. Never force-push shared history.

The reviewed frontend and new credential-free backend are permitted by the root ignore rules. Existing live APIs, private configuration, database dumps, server settings, and logs stay local. Shared sources are in `shared/`; run `node scripts/build.mjs` before reviewing generated copies.

Run the integration suites as described in `docs/verification.md`. Do not treat syntax checks or a secret scan as functional testing. Google OAuth, production email delivery, MySQL/MariaDB, and cPanel headers still require target-host verification.
