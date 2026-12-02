<div align="center">
  <img src="apps/website/public/wordmark.png" alt="DISON by NEWLINES" width="340" />

  <h3>Build Discord bots as plugins.</h3>

  <p>Discord Integration and Service Orchestration Network</p>

  <p>
    <a href="https://github.com/aiden6791/dison/actions/workflows/ci.yml"><img src="https://github.com/aiden6791/dison/actions/workflows/ci.yml/badge.svg?branch=main" alt="CI" /></a>
    <a href="https://github.com/aiden6791/dison/actions/workflows/consumer-install.yml"><img src="https://github.com/aiden6791/dison/actions/workflows/consumer-install.yml/badge.svg?branch=main" alt="Consumer installation" /></a>
    <a href="LICENSE"><img src="https://img.shields.io/badge/license-Apache--2.0-3c685d" alt="Apache 2.0" /></a>
    <img src="https://img.shields.io/badge/Node.js-22-3c685d" alt="Node.js 22" />
    <img src="https://img.shields.io/badge/status-pre--alpha-747474" alt="Pre-alpha" />
  </p>

  <p>
    <a href="#quick-start">Quick start</a> ·
    <a href="#plugin-development">Plugin development</a> ·
    <a href="#sdk">SDK</a> ·
    <a href="#documentation">Documentation</a> ·
    <a href="docs/ROADMAP.md">Roadmap</a>
  </p>
</div>

---

DISON is an object-oriented Discord plugin framework and runtime. Run a single bot, build independent plugins in TypeScript or JavaScript, and manage their lifecycle without duplicating the Discord connection.

> **Pre-alpha.** Source builds and automated tests are available now. The npm packages are not published, and live Discord QA is still pending. APIs may change before 1.0.

## Why DISON?

|                          |                                                                                   |
| ------------------------ | --------------------------------------------------------------------------------- |
| **One runtime**          | One Core owns the Discord Gateway and bot token.                                  |
| **A plugin-first SDK**   | Classes, decorators, commands, components, and lifecycle-managed utilities.       |
| **Three plugin formats** | Compiled directories, DocBlock scripts, and portable `.dison` archives.           |
| **Independent workers**  | Generation-scoped IPC, resource cleanup, restart limits, and dependency ordering. |
| **Operational tooling**  | Build, pack, validate, status, and reload with one CLI.                           |
| **Explicit permissions** | Declare capabilities and grant them separately in the operating configuration.    |

## Quick start

### Build from source

Requires **Node.js 22** and **pnpm 10.11.0**.

```sh
git clone https://github.com/aiden6791/dison.git
cd dison
pnpm install --frozen-lockfile
pnpm build
pnpm dison --root .runtime init
cp examples/Commands.ts .runtime/plugins/
pnpm dison --root .runtime start --mock
```

In another terminal:

```sh
pnpm dison --root .runtime status
pnpm dison --root .runtime plugin list
pnpm dison --root .runtime stop
```

To connect a dedicated Discord test application, set `DISCORD_TOKEN` in `.runtime/.env`, configure the required intents and grants, and remove `--mock`. See the [live QA guide](docs/LIVE-QA.md).

<details>
<summary>Package installation after publication</summary>

These package names describe the intended distribution contract; they are not yet publicly available.

**npm**

```sh
npm install @dison/core @dison/cli
npm exec -- dison init
```

**pnpm**

```sh
pnpm add @dison/core @dison/cli
pnpm exec dison init
```

Both package managers are tested against packed artifacts in CI. Node.js remains the execution runtime.

</details>

## Plugin development

### A single-file plugin

Save as `plugins/Hello.ts` inside the operating directory.

```ts
/**
 * @name Hello
 * @version 1.0.0
 * @api 1
 * @permission discord.message.reply
 */
import { Event, EventType, Listener, PluginBase } from "@dison/sdk";
import type { MessageCreateEvent } from "@dison/sdk";

class HelloListener extends Listener {
  @Event({ type: EventType.MessageCreate })
  public async onMessage(event: MessageCreateEvent): Promise<void> {
    const message = event.getMessage();

    if (message.getContent() === "!hello") {
      await message.reply("Hello from DISON!");
    }
  }
}

export default class Main extends PluginBase {
  protected onEnable(): void {
    this.getEventManager().registerListener(new HelloListener());
  }
}
```

The operator grants the requested capability in `dison.yml`:

```yaml
pluginGrants:
  Hello:
    - discord.message.reply
```

### Build and distribute

```sh
pnpm dison init Example
pnpm dison build Example
pnpm dison pack Example
pnpm dison validate Example/Example-1.0.0.dison
```

Copy the archive to the operating directory's `plugins/` folder, then run `dison plugin reload` against that runtime. Do not install duplicate copies of the same plugin.

## SDK

DISON runs on top of [discord.js](https://discord.js.org/). Import its native builders, constants and types directly in plugins. The Core supplies the pinned runtime dependency. Existing DISON builders remain compatible; supported JSON payload fields are validated before delivery.

```ts
import { EmbedBuilder } from "discord.js";
import { Dison } from "@dison/sdk";

const discord = Dison.getDiscord();
await discord.channels.send(channelId, {
  embeds: [new EmbedBuilder().setTitle("Hello from DISON")],
});
```

Use this inside an active invocation with the channel-send grant. See [ADR 0023](docs/adr/0023-discord-js-integration.md) for the compatibility boundary.

### Commands and rich responses

```ts
import { EmbedBuilder } from "discord.js";
import { Command, PluginBase } from "@dison/sdk";
import type { ActionContext } from "@dison/sdk";

class InfoCommand extends Command {
  public constructor() {
    super("info", "Show runtime information");
  }

  public async execute(context: ActionContext): Promise<void> {
    const embed = new EmbedBuilder()
      .setTitle("DISON")
      .setDescription("Plugin runtime")
      .setColor(0x3c685d)
      .setTimestamp();

    await context.reply({ embeds: [embed] });
  }
}

export default class Main extends PluginBase {
  protected onEnable(): void {
    this.getCommandManager().register(new InfoCommand());
  }
}
```

Use `!info` or configure `commandGuildId` for guild-scoped `/info`. Grant the relevant message or interaction reply capability.

### API overview

| Module       | Public API                                                                                                                           |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------ |
| Lifecycle    | `PluginBase`, `onLoad`, `onEnable`, `onDisable`                                                                                      |
| Events       | `Listener`, `Event`, `EventType`, typed event classes                                                                                |
| Commands     | `Command`, `CommandOption`, `ActionContext`                                                                                          |
| Interactions | `InteractionHandler`, button/select/modal submission                                                                                 |
| Builders     | `EmbedBuilder`, `MessageBuilder`, `ActionRowBuilder`, `ButtonBuilder`, `StringSelectMenuBuilder`, `ModalBuilder`, `TextInputBuilder` |
| Resources    | `Dison`, `Guild`, `GuildMember`, `Role`, `User`, `Channel`, `TextChannel`                                                            |
| Permissions  | `Permission`, `PermissionSet`                                                                                                        |
| Utilities    | `TaskScheduler`, `Task`, `Config`, `PluginData`, `ServiceManager`, `PluginLogger`                                                    |

See the [SDK specification](docs/specification/SDK.md) for signatures and limitations, and [ControlPanel.ts](examples/ControlPanel.ts) for a complete button, select menu, modal and persistent-data example.

## Architecture

```mermaid
flowchart TD
    D["Discord Gateway"] <--> C["DISON Core"]
    CLI["CLI"] --> C
    C <-->|"Validated IPC"| W1["Plugin Worker A"]
    C <-->|"Validated IPC"| W2["Plugin Worker B"]
    C <-->|"Validated IPC"| W3["Plugin Worker C"]
    W1 --- S1["@dison/sdk"]
    W2 --- S2["@dison/sdk"]
    W3 --- S3["@dison/sdk"]
```

The Core owns the connection and validates operations. Plugins receive SDK objects rather than raw Discord clients. Worker processes provide fault isolation, **not a security sandbox**; install only trusted code.

| Package           | Responsibility                                               |
| ----------------- | ------------------------------------------------------------ |
| `@dison/core`     | Gateway, plugin loading, supervision, permissions, resources |
| `@dison/sdk`      | Object-oriented plugin API                                   |
| `@dison/cli`      | Runtime control and plugin development                       |
| `@dison/protocol` | Validated IPC contracts and DTOs                             |

## Documentation

| Guide                                         | Description                       |
| --------------------------------------------- | --------------------------------- |
| [Running DISON](docs/RUNNING.md)              | Local setup and configuration     |
| [SDK](docs/specification/SDK.md)              | Public API and development model  |
| [Plugin format](docs/specification/PLUGIN.md) | Metadata, loaders and archives    |
| [CLI](docs/specification/CLI.md)              | Commands and operational workflow |
| [Architecture](docs/ARCHITECTURE.md)          | Runtime and package boundaries    |
| [Security](docs/specification/SECURITY.md)    | Capability and trusted-code model |
| [Live QA](docs/LIVE-QA.md)                    | Dedicated Discord test procedure  |
| [Roadmap](docs/ROADMAP.md)                    | Release scope and remaining work  |

## Development

```sh
pnpm build
pnpm typecheck
pnpm lint
pnpm test
pnpm format:check
pnpm test:consumer npm
pnpm test:consumer pnpm
```

CI validates Linux / Node.js 22. Live gateway tests, wider OS coverage, long-running stability and release approval remain separate requirements.

## License

DISON is licensed under [Apache License 2.0](LICENSE).

---

<div align="center">
  <sub>Developed by NEWLINES · Discord Integration and Service Orchestration Network</sub>
</div>
