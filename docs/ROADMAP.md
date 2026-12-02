# Roadmap

Current scope: pre-alpha, Node.js 22, npm/pnpm consumer packages. Public release is not approved.

| Area                              | Status                                                                                                    |
| --------------------------------- | --------------------------------------------------------------------------------------------------------- |
| 00/01 Architecture and Foundation | Implemented; ongoing maintenance                                                                          |
| 02 Protocol                       | Validated IPC and request correlation                                                                     |
| 03 Runtime                        | Worker lifecycle, scoped permissions and resource cleanup                                                 |
| 04 Plugin System                  | Archive, Directory and DocBlock loaders; dependency ordering                                              |
| 05 Discord API                    | Message events, prefix and basic slash commands, component submission handlers; richer SDK pending        |
| 06 CLI and packaging              | Pack, validate, full-set reload; installed tarball tests on Linux; individual update and rollback pending |
| 07 Reliability                    | Bounded recovery, quarantine, reload preflight and shutdown tests; soak and wider OS verification pending |
| 08 Release                        | Dedicated live Discord QA, reproducible release build, package scope ownership and approval pending       |

See LIVE-QA.md and the ADRs for exact limits. Passing mock and consumer CI is not proof of production readiness.
