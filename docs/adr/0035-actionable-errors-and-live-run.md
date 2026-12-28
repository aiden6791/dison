# ADR 0035 — Actionable errors and the real-server run

Errors state the reason and, where possible, the fix. Core rejections reach the plugin with their fixed Core text instead of one generic message; error codes are unchanged. Plugin failures are logged with the error message, bounded to 500 characters and passed through secret redaction. Plugin authors must still keep user content and credentials out of error messages. Startup prints only messages written for the operator: configuration paths, lock state and token or intent problems. YAML source text and dependency errors are never printed. Discord users see a short notice in Korean or English without internal details.

The 24-hour mock soak gate and its two workflows are removed. The mock workload only increments a counter and cannot exercise Discord, reconnects or voice, and a 5.5-hour run already passed. A run of at least 3 days on a real server replaces it. The 30-second smoke stays in CI, and the 5.5-hour evidence is retained.
