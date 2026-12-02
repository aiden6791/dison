# ADR 0026 — SQL storage and scoped Discord mutations

Keep JSON configuration/data backward compatible. Add explicit nested paths and snapshots. SQL storage is a separate plugin-local JSON key-value API, using SQLite or PostgreSQL selected by the operator. No implicit migration, arbitrary SQL, credentials in IPC or cross-plugin namespace selection. JSON import is transactional and insert-only. See STORAGE.md.

Reuse discord.js for explicit management operations. Require manifest permission, operator grant, active invocation, invoking member and bot permissions, hierarchy and current guild constraints. Never expose webhook tokens or unrestricted REST. See DISCORD-ADAPTER.md. Live verification remains a release gate.
