# Live Discord and release QA

Run against a dedicated test application and guild only. Never commit credentials or use a production bot. No live results are claimed until the following steps are executed with an authorized token.

1. Build the repository and pass CI and both consumer package tests.
2. Initialize a disposable operating directory. Set DISCORD_TOKEN in its private .env. Enable GuildMessages and MessageContent in dison.yml and the test application's developer portal. Set commandGuildId to the test guild ID.
3. Copy examples/Commands.ts into plugins/ and grant both discord.message.reply and discord.interaction.reply to Commands in pluginGrants.
4. Start without --mock. Confirm status shows Commands enabled. In the test guild invoke !ping and /ping; confirm Pong! from the bot. Verify slash registration is confined to the configured guild.
5. Test a known button, string select and modal submission using registered custom IDs from a dedicated fixture. SDK component creation remains separate work; do not treat mock action routing as live interaction QA.
6. Remove the interaction reply grant, restart, and confirm a denied response cannot reach Discord. Restore the grant in the test environment only.
7. Reload valid and invalid plugins, verify old generation preservation on invalid preflight, and inspect logs and status. Stop, verify the control endpoint and lock are removed.
8. Record timestamp, commit, Node/OS, package manager, sanitized results, failure details and operator sign-off. Do not store a token, user message content or interaction token in evidence.

Release remains blocked on live verification, broader SDK and lifecycle features, supported-OS testing, lockfile reproducibility, long-running soak and package scope ownership/approval. npm publication is not performed by CI.
