# Release validation checklist

Status: PRE-ALPHA / FEATURE FREEZE. A release requires evidence for one candidate commit and explicit owner approval. Do not mark a skipped, canceled, queued, or running job as passed.

| Gate | Required evidence |
| --- | --- |
| Source integrity | Candidate commit, clean checkout, frozen dependency lockfile |
| Core CI | Build, typecheck, lint, tests, formatting and mock smoke |
| Security | Production and full dependency audit; investigate every reported advisory |
| Database | PostgreSQL integration and SQLite contract tests |
| Consumer compatibility | Both npm and pnpm packed-package tests |
| Installer | Ubuntu, macOS and Windows all successful |
| Website | Production build, API docs generation and browser smoke |
| Long mock soak | At least 24 continuous hours on one runtime, with retained metrics |
| Live Discord | Dedicated application and guild; scoped grants, negative tests and sanitized evidence |
| Publication | Package scope ownership, version review and explicit owner approval |

All six GitHub workflows can be dispatched manually for the same candidate. Path-filtered or canceled jobs cannot establish a release gate. For a hosted soak shorter than 24 hours, retain evidence as partial validation only; do not combine separate runners to claim one continuous run.

Record commit, timestamp, platform, Node version, exact commands, CI links, durations, test results, remaining defects, and approval. Do not include tokens, private configuration, or Discord message content. See LIVE-QA.md for the test procedure.
