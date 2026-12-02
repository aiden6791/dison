# DISON — Agent instructions

Discord Integration and Service Orchestration Network / NEWLINES / Apache-2.0 / TypeScript / Node.js / pnpm workspace.
Read docs/ARCHITECTURE.md, ROADMAP.md and relevant specifications before editing. Follow the current task only. Preserve existing work; inspect git status and repository contents first. No empty managers, fake tests, unapproved publishing, destructive git operations or secrets in commits. Public SDK is OOP; internal implementation may use functions. Record contract changes in ADRs. Run build, typecheck, lint and tests; report actual results, commit hashes and blockers. Push only when authorized. Never describe process isolation as a security sandbox.

Read docs/CODE_STYLE.md before writing source. Do not commit compressed one-line implementations. Preserve public contracts during style-only refactors.

During initial development, commit directly to main unless the owner explicitly requests a separate branch. Preserve commit history; no force pushes. CI failures must remain visible and be corrected before claiming completion.

Support npm and pnpm only in consumer installations. Bun and Yarn are outside the supported scope. Keep repository development on pnpm; do not publish packages without approval. Require both packed-consumer CI jobs to pass before claiming installation compatibility.

Reuse discord.js for Discord builders, constants, types, Gateway and REST operations. Prefer native discord.js imports and scoped Core adapter operations over new duplicate SDK wrappers. Keep legacy SDK APIs compatible and never expose the Core token or arbitrary Client/REST invocation. Document the exact supported payload subset; do not imply full discord.js compatibility.

Batch changes before pushing. Use reviewable logical commits and one remote update per validated batch; do not push intermediate formatting or exploratory changes merely to run CI. If local execution is unavailable, disclose that limitation and use one complete remote validation batch. Avoid parallel duplicate validation branches. Preserve failed results; do not skip checks to claim success. Full release validation is explicit, including all specialist workflows, irrespective of path filters. Never start long hosted soak runs without an explicit request. Keep public release and paid runners separately approved.
