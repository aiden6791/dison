# ADR 0029 — Stabilization at validation and transport boundaries

Preserve the existing TypeScript SDK surface. Validate outbound IPC responses before serialization; reject unsupported JSON arrays and return bounded errors for invalid results. Await configuration validation on a detached input snapshot so caller mutations or asynchronous validation cannot cause unvalidated writes. A scoped transport deadline revokes the invocation and prevents subsequent queued operations from starting; an already transmitted operation has an unknown outcome and must not be retried blindly.

No new plugin APIs, dependency upgrades, Python runtime, package publication or production credentials are introduced. Live Discord and long-duration QA remain separate release gates.
