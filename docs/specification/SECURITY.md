# Security model

Plugins are trusted local code. Child processes isolate crashes and event loops, not filesystem/network access. Removing environment secrets does not stop a plugin reading .env under same OS user. Untrusted code requires OS sandbox/container and separate credentials/filesystem permissions. Core capability checks protect SDK operations only. Default deny undeclared capabilities; operator grants must be distinct from requested permissions. Validate archives, IPC and config; bound queues, archive sizes, timeouts and worker count. Do not log secrets. No automatic dependency installation or remote code downloads.

Channel resource reads and sends enforce invoking member and bot permissions, in addition to manifest and operator grants. Cache misses fail closed. Discord actor permissions can become stale between authorization and REST execution; use dedicated live QA and do not treat this runtime as a sandbox. A transport timeout does not prove a side effect was canceled; do not blindly replay storage or Discord mutations.

IPC responses are checked before serialization in both directions. Invalid or oversized handler results become bounded error responses instead of malformed wire messages. Sparse arrays and non-index array properties are rejected. A scoped operation deadline revokes the invocation and prevents remaining queued operations from starting; it cannot cancel a Discord request that already reached the transport.

The dependency audit workflow independently checks production and full workspace dependencies against the package registry advisory service at moderate severity or above. Audit failures remain visible and require triage; a passing audit is not proof that dependencies are free of unknown vulnerabilities.

Dependency remediation removes Vitest and its worker pool from this workspace; the dependency-boundary test uses Node's built-in test runner. Core and CLI use Zod 4 with explicit record keys and complete configuration defaults. Discord.js stays on major version 14; verify its transitive HTTP dependencies in both frozen and packed installations. Never suppress an advisory solely to pass CI.

The follow-up remediation updates YAML to 2.8.3 and pins the development-only TypeScript ESTree minimatch dependency to 11.0.8. Keep the override narrow; recheck it on toolchain upgrades.
