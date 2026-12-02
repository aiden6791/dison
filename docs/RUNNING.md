# Running DISON in development

Use Node 22 and pnpm 10.11.0. Packages remain private and unpublished.

From the repository root:

```sh
pnpm install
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

Use `--root <directory>` for a different operating directory. For live mode, set DISCORD_TOKEN in .env, enable GuildMessages and MessageContent in dison.yml and the Discord developer portal, then start without --mock. To allow HelloWorld replies, add the following operator grant to dison.yml (the manifest also requests it):

```yaml
pluginGrants:
  HelloWorld:
    - discord.message.reply
```

The example replies Pong! to !ping. The old onMessage return hook is replaced by Listener/Event registration. Use only trusted plugins. Live Discord testing remains pending.

The CLI currently supports init, build, validate, start, stop, status, version, doctor and plugin list. The directory build bundles JavaScript dependencies and externalizes @dison/sdk. Other formats and hot plugin operations remain pending. No npm publication or automatic dependency installation.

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
