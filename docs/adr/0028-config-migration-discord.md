# ADR 0028 — YAML, migration and scoped adapter expansion

YAML is explicit opt-in and retains JSON as a backup. Schema validation is plugin-local and opt-in. Migration metadata is isolated from plugin keys; versions advance consecutively in the same transaction as data. Portable logical snapshots are bounded and restore only into empty storage. Full physical backups remain operator-managed.

Add public threads, categories, reactions, timeout and unban through the existing invocation-scoped Discord gateway. Introduce a separate reaction capability. Effective permission queries are channel-scoped; role changes require hierarchy and reject Administrator or unknown flags. No raw REST, private threads, arbitrary overwrites or Python runtime. Live Discord testing remains a release gate.
