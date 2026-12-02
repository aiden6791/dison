# Development workflow

Use Node 22 and pinned pnpm. Generate and commit a lockfile, then enforce frozen installs. Run pnpm build, typecheck, lint, test and format:check. No real Discord token in tests. Mock gateway for deterministic integration; report live tests separately. Work in reviewable commits. Report actual checks and blockers. No publishing without approval.

## Batched integration and CI usage

Collect related changes locally, run the full local checks, and push once per integration batch. Main and pull requests targeting main receive the core CI suite; ordinary feature branch pushes do not trigger it. Specialist workflows filter paths on main pushes and pull requests. Manual workflow dispatch is available for all six workflows, even when their path filters did not match. A skipped workflow is not a successful verification. Concurrency cancels superseded runs of the same workflow and ref, not other branches or hosted soak runs. Keep the frozen lockfile, security audit, installer matrix and both consumer managers. Website artifacts expire after three days. Do not store credentials in CI or use paid runners without approval.

Before a release candidate, execute CI, Dependency security audit, PostgreSQL storage, Consumer installation, Installer, and Website against the same commit, regardless of changed paths. Verify the result of every required job, especially macOS, npm and pnpm. Use the release checklist for the remaining evidence gates.
