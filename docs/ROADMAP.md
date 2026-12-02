# Roadmap

Current scope: pre-alpha, Node.js 22, npm/pnpm consumer packages. Public release is not approved.

| Area                  | Status                                                                                               |
| --------------------- | ---------------------------------------------------------------------------------------------------- |
| Foundation / Protocol | Validated worker IPC, lifecycle and resource ownership                                               |
| Plugin System         | Archive, Directory and DocBlock loaders; dependency ordering                                         |
| Discord SDK           | Typed events, resource snapshots, scoped Discord mutations and interactive builders |
| Plugin utilities      | Scheduler, nested JSON config/data, SQL key-value storage, logger and services                                   |
| CLI                   | Pack, validate, individual lifecycle, offline archive management and interactive console             |
| Reliability           | Bounded recovery, quarantine, shutdown, regression tests; long soak pending                          |
| Release               | Dedicated live Discord QA, wider OS coverage, package scope ownership and approval pending           |

SDK coverage is intentionally narrower than discord.js. Live verification and unimplemented operations remain separate gates; passing mock CI does not prove production readiness.
