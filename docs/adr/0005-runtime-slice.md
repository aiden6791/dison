# ADR 0005 — Mock runtime vertical slice

The core/runtime branch connects directory discovery, validated manifests, child-process lifecycle, JSON-RPC requests and shutdown. Mock mode is explicit and does not connect to Discord. The initial loader accepts compiled .mjs directory plugins with api "1"; nonempty dependency and permission lists are rejected until their contracts are implemented. SDK resolution is tested using a canonical absolute SDK module URL in the fixture, not installed-package resolution. The worker receives an empty environment; this is not a sandbox.

Remaining gaps: actual gateway, archive/script loaders, resource registrations and cleanup, restart policy, worker limits, bounded global shutdown, stale lock recovery, worker logging, installed SDK resolution, complete manifest validation and CI verification. No release or merge until checks are run. The runtime integration test is authored but not yet executed.
