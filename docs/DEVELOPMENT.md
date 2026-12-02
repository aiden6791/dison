# Development workflow

Use Node 22 and pinned pnpm. Generate and commit a lockfile, then enforce frozen installs. Run pnpm build, typecheck, lint, test and format:check. No real Discord token in tests. Mock gateway for deterministic integration; report live tests separately. Work in reviewable commits. Report actual checks and blockers. No publishing without approval.
