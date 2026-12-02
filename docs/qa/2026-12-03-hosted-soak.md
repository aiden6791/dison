# Hosted mock soak evidence — December 3, 2026 (JST)

Status: PASS for the observed 5.5-hour mock workload; PARTIAL for release validation.

## Provenance

- Tested commit: `43cc60efe0abbf5e0a9ebcf7acae31af5cac7f56`.
- Branch: `qa/live-discord`.
- Runtime source baseline: `52a9ed899466ff3706ebdba40220f111302ef225`. The tested commit differs from this baseline only by the hosted-soak workflow. Main `c7c0f28` also differs from the baseline only by CI configuration and documentation. This is not a same-commit release certification.
- Environment: Linux, Node.js v22.23.5, GitHub-hosted standard runner.
- Start: 2026-12-02 15:21:03.879 UTC (2026-12-03 00:21:03.879 JST).
- Finish: 2026-12-02 20:51:04.446 UTC (2026-12-03 05:51:04.446 JST).
- Command: `pnpm qa:soak 19800 "$RUNNER_TEMP/dison-soak.ndjson"`.
- [Workflow and retained evidence](https://github.com/aiden6791/dison/actions/runs/46913412203), artifact ID 15651908153, compressed size 192533 bytes, seven-day retention.

## Measured results

- Runtime loop elapsed time: 19800433 ms (5 h 30 min 0.433 s).
- Memory samples: 3957.
- Completed worker reloads: 65.
- Durable SQLite counter: 191279.
- Observed maximum pending storage operations: 1.
- Every recorded plugin sample was healthy in the successful run; the runner asserts enabled state and increasing durable progress.
- Shutdown, old-worker exit checks and Core lock removal passed.
- Core RSS first / peak / last sampled: 129208320 / 130519040 / 124874752 bytes.
- Worker RSS first / peak / last sampled: 71790592 / 74170368 / 72318976 bytes.

The sampled Core peak was approximately 1.25 MiB above its first sample; the last sample was below the first. Worker RSS peaked approximately 2.27 MiB above its first sample. Workers are replaced periodically, so these values do not establish leak-free operation of a single uninterrupted worker. All memory values are observations, not hard resource limits.

## Main integration evidence

The following workflows completed on main commit `c7c0f28892b196d65936e01ecb93e6fdf2264b49`:

- [Core CI](https://github.com/aiden6791/dison/actions/runs/46919563704): FAIL, Markdown formatting only; build, typecheck, lint, tests and mock smoke passed.
- [Dependency audit](https://github.com/aiden6791/dison/actions/runs/46919563971): PASS.
- [PostgreSQL](https://github.com/aiden6791/dison/actions/runs/46919563981): PASS.
- [npm and pnpm consumer installation](https://github.com/aiden6791/dison/actions/runs/46919563943): PASS.
- [Installer](https://github.com/aiden6791/dison/actions/runs/46919564062): PASS.
- [Website](https://github.com/aiden6791/dison/actions/runs/46919563794): PASS.

## Next batch and release blockers

1. Preserve this partial evidence. Do not repeat long hosted runs without approval.
2. Run the full 24-hour mock soak on one authorized persistent runtime; separate GitHub jobs do not meet this continuity requirement.
3. Execute the dedicated Discord test-guild procedure in LIVE-QA.md, including negative authorization cases and reconnect behavior.
4. Perform full release validation against one candidate commit and obtain owner approval before publishing.

No real Discord gateway, production credentials, PostgreSQL long-duration soak, or 24-hour continuous run was exercised in the hosted workload. No release is authorized by this report.
