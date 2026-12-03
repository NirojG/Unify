# Unify

Unify brings student services together, including UnifyJobs and the UnifyAI assistant.

This repository contains browser interfaces and general workflow documentation. Live APIs, credentials, database exports, logs, and host configuration remain local. This is not a complete deployable server backup.

- `unifyjobs.ghanti.org/unifyjobs.ghanti.org/`: jobs interface, styles, and browser configuration.
- `unify.ghanti.org/unify.ghanti.org/index.html`: assistant interface.
- [System workflows](docs/workflows.md)
- [Server migration plan](docs/migration.md)
- [Development and publishing](docs/development.md)

The original export directory structure is preserved. Both interfaces require separately managed backend services for live functionality. Static previews alone cannot provide jobs or AI responses.
