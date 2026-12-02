# Core specification

First run creates dison.yml, .env (empty token template), .gitignore, plugins/, plugin-data/, logs/, cache/, backups/, crash-reports/, runtime/. Never overwrite existing files. Missing token: explain configuration and exit without connecting. Invalid config: nonzero exit. Use atomic lock with stale-lock verification. Resolve paths relative to operating directory.

Configuration defaults (proposed): startup 30s, shutdown 10s, request 10s, 3 restarts per 60s, log retention 30 days. Explicit gateway intents; privileged intents opt-in. Validate configuration with schema. Redact secrets. Strip token and sensitive environment variables from worker environment; do not claim filesystem isolation.

Plugin states: discovered, validated, loaded, enabling, enabled, disabling, disabled, failed, quarantined. Supervisor owns restart decisions. Generation ID prevents stale worker responses and registrations. Resource registry tracks commands/events/tasks/services per plugin generation. On failure revoke registrations, reject pending requests and terminate worker; bounded restart with backoff; quarantine after threshold. Reload disables old generation before enabling new; rollback code does not imply data rollback. SIGINT/SIGTERM graceful shutdown with hard deadline.
