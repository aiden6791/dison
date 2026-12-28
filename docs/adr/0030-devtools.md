# ADR 0030 — Local DevTools and diagnostics

Use a namespaced local CLI rather than a privileged Discord plugin. Reuse the existing scaffolder, compiler and archive format; require a new extraction directory and archive output. Extend authenticated status with active capability grants and per-event subscriptions from the actual registries. These fields are observational, not new plugin capabilities. Archive extraction is compiled output only. Keep the existing commands and public SDK compatible. The full 24-hour soak requires an isolated dedicated runner and explicit manual dispatch; do not claim several shorter jobs are continuous.

The 24-hour soak requirement is superseded by ADR 0035.
