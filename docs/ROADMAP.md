# Roadmap

Current scope: pre-alpha, Node.js 22, npm/pnpm consumer packages. Public release is not approved.

| Area                  | Status                                                                                     |
| --------------------- | ------------------------------------------------------------------------------------------ |
| Foundation / Protocol | Validated worker IPC, lifecycle and resource ownership                                     |
| Plugin System         | Archive, Directory and DocBlock loaders; dependency ordering                               |
| Discord SDK           | Typed events, scoped moderation, threads, categories, reactions and permission operations  |
| Plugin utilities      | JSON/YAML config, atomic SQL transactions, migrations, snapshots and services              |
| CLI                   | Pack, validate, individual lifecycle, offline archive management and interactive console   |
| Reliability           | Bounded recovery, quarantine, shutdown, regression tests; long soak pending                |
| Release               | Dedicated live Discord QA, wider OS coverage, package scope ownership and approval pending |

SDK coverage is intentionally narrower than discord.js. Live verification and unimplemented operations remain separate gates; passing mock CI does not prove production readiness.

Feature freeze: stabilize the TypeScript SDK, run security regression tests and complete dedicated live Discord QA before introducing new features or Python support. No public package release until the gates above pass.

Mock soak smoke is included in CI. A completed 24-hour evidence run and dedicated Discord Live QA remain explicit release gates; a smoke result cannot close them.

Remote validation uses batched integration and path-filtered specialist workflows. Full release verification remains mandatory and can be dispatched independently of path filters. See RELEASE-CHECKLIST.md for evidence requirements.

Owner-approved exception to the feature freeze: local DevTools development utilities, without expanding Discord mutation capabilities or changing the plugin SDK contract. The 24-hour mock soak is prepared as a manual dedicated-runner workflow; actual execution is a separate evidence gate.

Owner-approved development batch: local watcher, bounded background messaging, explicit interaction responses, plugin scenario testing and resource access, plus reference plugins. Command subcommands, typed options and scoped autocomplete are included; a pinned-catalog repository client is included; Python is excluded. The official reference plugins and additional reaction/member/channel event DTOs are included. No public release or live Discord readiness is implied by this batch.
