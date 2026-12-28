# Release validation checklist

Status: PRE-ALPHA / FEATURE FREEZE. A release requires evidence for one candidate commit and explicit owner approval. Do not mark a skipped, canceled, queued, or running job as passed.

| Gate                   | Required evidence                                                                     |
| ---------------------- | ------------------------------------------------------------------------------------- |
| Source integrity       | Candidate commit, clean checkout, frozen dependency lockfile                          |
| Core CI                | Build, typecheck, lint, tests, formatting and mock smoke                              |
| Security               | Production and full dependency audit; investigate every reported advisory             |
| Database               | PostgreSQL integration and SQLite contract tests                                      |
| Consumer compatibility | Both npm and pnpm packed-package tests                                                |
| Installer              | Ubuntu, macOS and Windows all successful                                              |
| Website                | Production build, API docs generation and browser smoke                               |
| Real-server run        | At least 3 days on a live server without a crash, stuck bot or growing memory         |
| Live Discord           | Dedicated application and guild; scoped grants, negative tests and sanitized evidence |
| Publication            | Package scope ownership, version review and explicit owner approval                   |

All six GitHub workflows can be dispatched manually for the same candidate. Path-filtered or canceled jobs cannot establish a release gate.

Record commit, timestamp, platform, Node version, exact commands, CI links, durations, test results, remaining defects, and approval. Do not include tokens, private configuration, or Discord message content. See LIVE-QA.md for the test procedure.

## Latest partial validation evidence

- [Hosted mock soak, December 3, 2026 (JST)](qa/2026-12-03-hosted-soak.md): 5.5 continuous hours passed. The former 24-hour mock gate was replaced by the real-server run; see ADR 0035.
- The main CI run for `c7c0f28` passed build, typecheck, lint, tests and mock smoke, but failed Markdown formatting. The five specialist workflows passed, including all three installer platforms.
- The next candidate still requires a complete same-commit validation, a real-server run and dedicated live Discord QA.
