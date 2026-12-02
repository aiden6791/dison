# ADR 0012 — Brand and worker shutdown

DISON means Discord Integration and Service Orchestration Network, adopted by the owner on 2026-12-02. Preserve the public wordmark and concise homepage hero. Consumer package managers: npm and pnpm only; Node.js 22 remains the execution runtime.

Repeated WorkerRuntime.stop calls share one shutdown operation; a later forced stop may interrupt graceful shutdown. Close pending RPCs on disconnect, handle failed sends without unhandled promise rejection, and reject duplicate or excessive concurrent reverse requests by terminating the offending worker. The inbound concurrency limit is 16 per worker, separate from the existing eight-reply event quota. In-flight external side effects cannot be undone by disconnect.

CI continues independent typecheck, lint and format diagnostics after a failed build if installation succeeded; tests still require a successful build. Failures are not ignored. Consumer jobs include root development tooling. Regression test covers concurrent graceful shutdown. Full verification and the original failed run logs remain pending.
