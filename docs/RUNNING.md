# Running the development runtime

The main branch is under initial development and is not a release. Use Node 22 and pnpm 10.11.0.

1. Run pnpm install and pnpm build at the repository root.
2. Run node packages/core/dist/main.js --mock to initialize the working directory. Stop with Ctrl+C.
3. Copy examples/HelloWorld into plugins/HelloWorld.
4. Ensure @dison/sdk resolves to the same installed module as the core worker. For a repository-root run, create a root node_modules/@dison/sdk symlink to packages/sdk if the workspace did not provide one.
5. Add GuildMessages and MessageContent to intents in dison.yml. Enable Message Content Intent in the Discord developer portal.
6. Set DISCORD_TOKEN in the process environment, or use Node's --env-file=.env option with the generated .env.
7. Run node --env-file=.env packages/core/dist/main.js and send !ping in a channel the bot can read and reply to.

Use only trusted plugins. The current loader accepts compiled .mjs directory plugins. The temporary message hook returns a reply string. Messages arriving during processing are dropped. No automatic package installation, arbitrary REST access, or release publishing is implemented. Live Discord and installed-package resolution have not been verified.
