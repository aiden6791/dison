# Running DISON in development

Use Node 22 and pnpm 10.11.0. Packages remain private and unpublished.

For the cross-platform source installer and local launchers, see [INSTALLATION.md](INSTALLATION.md). Stop Core before reinstalling.

For manual builds from the repository root:

```sh
pnpm install --frozen-lockfile
pnpm build
node packages/cli/dist/main.js init
node packages/cli/dist/main.js init HelloWorld
node packages/cli/dist/main.js build HelloWorld
node packages/cli/dist/main.js validate HelloWorld
mv HelloWorld plugins/HelloWorld
node packages/cli/dist/main.js start --mock
```

In a second terminal, use the same operating directory:

```sh
node packages/cli/dist/main.js status
node packages/cli/dist/main.js plugin list
node packages/cli/dist/main.js stop
```

Use `--root <directory>` for a different operating directory. For live mode, set DISCORD*TOKEN in .env, enable GuildMessages and MessageContent in dison.yml and the Discord developer portal, then start without --mock. To run a plugin as its own bot, add DISCORD_TOKEN*<PLUGIN NAME> to .env (uppercase, hyphens as underscores, for example DISCORD_TOKEN_DAILYNEWS); plugins without one use DISCORD_TOKEN. To allow HelloWorld replies, add the following operator grant to dison.yml (the manifest also requests it):

```yaml
pluginGrants:
  HelloWorld:
    - discord.message.reply
```

The example replies Pong! to !ping. The old onMessage return hook is replaced by Listener/Event registration. Use only trusted plugins. Live Discord testing remains pending.

The CLI currently supports init, build, pack, validate, start, stop, status, version, doctor and plugin list/reload. The directory build bundles JavaScript dependencies and externalizes @dison/sdk and discord.js. Plugin reload is implemented for the full installed set; other hot operations remain pending. No npm publication or automatic dependency installation.

## Consumer installation (after publication)

The packages are not yet published. The following commands specify the intended installation contract, not a currently available registry release.

| Task                  | npm                                  | pnpm                              |
| --------------------- | ------------------------------------ | --------------------------------- |
| Install runtime       | `npm install @dison/core @dison/cli` | `pnpm add @dison/core @dison/cli` |
| Install plugin SDK    | `npm install @dison/sdk`             | `pnpm add @dison/sdk`             |
| Install developer CLI | `npm install -D @dison/cli`          | `pnpm add -D @dison/cli`          |
| Initialize            | `npm exec -- dison init`             | `pnpm exec dison init`            |
| Start                 | `npm exec -- dison start`            | `pnpm exec dison start`           |

Use a direct CLI dependency in both modes. The source workspace still uses pnpm. To test packed packages without publishing, build the runtime packages and run `pnpm test:consumer npm` and `pnpm test:consumer pnpm` on Linux with registry access.

## Single-file plugins

Copy `examples/HelloWorld.ts` into the operating directory's `plugins/` folder, or create a trusted .ts, .js or .mjs file with a leading DocBlock:

```ts
/**
 * @name Simple
 * @version 1.0.0
 * @api 1
 */
import { PluginBase } from "@dison/sdk";

export default class Main extends PluginBase {}
```

The loader compiles and bundles the script without modifying its source. It uses `cache/scripts/` for verified compiled output and the worker's canonical SDK mapping. Required dependencies must already be installed by the developer. No automatic installation occurs. Use `pnpm dison validate plugins/Simple.ts` in the source workspace to validate without executing. Set `pluginFormats: { directory: true, script: false }` in dison.yml to disable scripts. For the HelloWorldScript reply example, grant discord.message.reply under its exact plugin name.

Required and optional dependencies use plugin names (case-insensitive). Missing required dependencies and required cycles are rejected; optional dependencies may be absent. Unexpected enabled-worker exits use the configured bounded recovery policy.

## Archive plugins

Build a directory plugin, then pack and validate it:

```sh
pnpm dison build HelloWorld
pnpm dison pack HelloWorld
pnpm dison validate HelloWorld/HelloWorld-1.0.0.dison
```

Copy the archive into plugins/ instead of the source directory. Do not install both copies with the same name. The runtime verifies hashes and extracts a content-addressed cache. Set pluginFormats.archive to false to disable this format. See ADR 0014 for the supported ZIP profile and limits.

## Commands and reload

Copy examples/Commands.ts into plugins/ and grant its two reply capabilities. The same command handler accepts !ping and /ping. Slash registration is opt-in through commandGuildId in dison.yml; it upserts commands in that guild only. See the SDK specification and ADRs 0019–0022 for the expanded interaction and utility APIs. Copy examples/ControlPanel.ts and grant discord.interaction.reply to ControlPanel to exercise the interactive panel in a dedicated test guild. See LIVE-QA.md for live testing.

```sh
pnpm dison plugin reload
pnpm dison status
```

Reload verifies the entire plugin set before stopping the previous generation, then replaces the workers while keeping the Gateway connected. Invalid preflight retains the previous generation. Runtime activation failures are reported; no automatic code/data rollback is promised. Use a restart for configuration changes.
