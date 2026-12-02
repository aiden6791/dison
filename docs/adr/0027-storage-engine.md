# ADR 0027 — Bounded storage engine and transactions

Preserve the JSON key-value contract and existing SQL schema. Reuse a lazy PostgreSQL pool per manager generation; initialize the fixed schema once, retry only idempotent initialization, and serialize operations by plugin with transaction-scoped advisory locks. Execute SQLite statements in a dedicated worker thread, not the Core event loop. Bound pending calls and terminate resources on manager shutdown. A worker or connection failure is reported without driver diagnostics or credentials crossing IPC.

Expose bounded declarative transactions, not callbacks, SQL or long-lived transaction handles. Conditional expectations distinguish null from missing values and roll back all changes on conflict. Do not automatically replay writes on transport failure. Health is observational, not an active database probe. Existing storage files and PostgreSQL table remain compatible. Live Discord QA is outside this change.
