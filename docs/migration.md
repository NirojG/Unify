# Server migration plan

1. Before the old host expires, create a private encrypted backup of application services, configuration, and data. Store the backup password separately.
2. Test that the backup can be restored. GitHub is not a substitute for this backup.
3. Privately inventory required runtimes, dependencies, scheduled tasks, domains, and access permissions.
4. Prepare the replacement host and transfer private services and data through a secure channel. Keep credentials outside public source control.
5. Deploy the reviewed browser interfaces and configure their service connections privately.
6. Test jobs, search, filters, saved items, and assistant responses in staging. Verify collection and scheduling independently.
7. Take a final backup, coordinate the switch, and verify both services after the move. Keep a rollback copy until the replacement is confirmed.
8. Revoke access on the retiring host and rotate credentials after the transfer.

The current deployment has been moved to the new cPanel host. Private configuration and the jobs import service are managed separately from the public package. Google sign-in and session persistence were verified with one account; its public release remains pending. Confirm email delivery, public sign-in, authenticated community workflows, and a completed collection run before decommissioning the old host.
