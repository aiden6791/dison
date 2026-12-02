# Live Discord and release QA

Run against a dedicated test application and guild only. Never commit credentials or use a production bot. No live results are claimed until the following steps are executed with an authorized token.

1. Build the repository with the frozen lockfile and pass CI and both consumer package tests.
2. Initialize a disposable operating directory. Set DISCORD_TOKEN in its private .env. Configure Guilds, GuildMessages and MessageContent intents and the corresponding developer-portal settings. Enable GuildMembers or GuildVoiceStates only for their specific tests. Set commandGuildId to the test guild ID.
3. Copy examples/Commands.ts and examples/ControlPanel.ts into plugins/. Grant discord.message.reply and discord.interaction.reply to Commands; grant discord.interaction.reply to ControlPanel.
4. Start without --mock. Confirm both plugins are enabled. In the test guild invoke !ping and /ping; confirm Pong! from the bot. Verify slash registration is confined to the configured guild.
5. Invoke /panel. Verify the button and string select render. Select a theme, click Edit, submit the modal and check the plugin-data/controlpanel/data.json file. Confirm the modal is the initial interaction response, mentions are suppressed and missing fields are handled.
6. Exercise a typed slash option, cache-backed GuildMember/Role lookup and registered join/leave, message-deletion and voice-channel events in dedicated fixtures. Confirm no cross-guild resource access. Do not treat mock routing as live Discord QA.
7. Remove the interaction reply grant, restart, and confirm a denied response cannot reach Discord. Restore the grant in the test environment only.
8. Reload valid and invalid plugins, verify old generation preservation on invalid preflight, and inspect logs and status. Stop, verify the control endpoint and lock are removed.
9. Record timestamp, commit, Node/OS, package manager, sanitized results, failure details and operator sign-off. Do not store a token, user message content or interaction token in evidence.

Release remains blocked on live verification, remaining SDK and lifecycle features, wider OS testing, long-running soak and package scope ownership/approval. The repository lockfile is frozen in CI. npm publication is not performed by CI.

## Extended management QA

With disposable targets in the same test guild and a non-administrator test actor, verify timeout/clear, ban/unban, reactions (own removal only), public thread create/archive/delete, category create/move and empty-only deletion, effective channel permissions and non-admin role mask updates. Repeat with missing manifest/operator grants, actor/bot permissions, higher roles, cross-guild IDs and nonempty categories. No actual Discord credentials or live results are implied by mock tests.

## Soak evidence requirements

Run the current main commit in a disposable environment for at least 24 hours. Record process and worker counts, RSS, pending requests, DB failures, reconnects, dropped dispatches and restart counts at fixed intervals. Exercise reload and graceful stop with no production credentials. A short automated lifecycle or lock-contention test does not satisfy this gate.

The resource lifecycle contract test performs twelve consecutive full plugin reloads in a disposable mock runtime and checks worker exit and persisted SQLite counters. It is a short regression test, not the 24-hour soak or live Discord evidence.

## Executable mock soak

After pnpm install --frozen-lockfile and pnpm build, run `pnpm qa:soak 30` for a short smoke or `pnpm qa:soak 86400 /path/to/new-evidence.ndjson` for the full 24-hour mock run. The optional evidence path must not exist. The runner creates and removes its own disposable operating directory and does not connect to Discord. It exercises real worker IPC, scheduled transactional SQLite writes and periodic full reloads, verifies replaced workers exit, measures Core and plugin RSS and heap, and checks durable progress and clean shutdown. Evidence is emitted as JSON lines and may be saved independently of the runtime. A passing run demonstrates only the mock workload; RSS samples are observations, not proof of absence of memory leaks. Live Discord, reconnect behavior, gateway drops and PostgreSQL outage recovery require separate evidence. No tokens or production configuration are needed.

## Dedicated 24-hour runner

The manual 24-hour mock-soak workflow uses a dedicated Linux x64 self-hosted runner labeled dison-soak. Register only an isolated, authorized runner restricted to trusted main workflows; do not attach a personal or production host to this public repository. The workflow has no push or pull-request trigger, does not use Discord secrets, and cannot run on a standard GitHub-hosted runner. Manually dispatch it on main after reviewing the candidate and runner availability. The 5.5-hour hosted pass is partial evidence, not a substitute for the continuous 24-hour run.
