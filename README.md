<div align="center">
  <img src="apps/website/public/wordmark.png" alt="DISON" width="360" />

  <h2>One bot. Independent plugins.</h2>
  <p>Discord Integration and Service Orchestration Network</p>
  <p>An object-oriented plugin framework built on discord.js.</p>

  <a href="https://github.com/aiden6791/dison/actions/workflows/ci.yml"><img src="https://github.com/aiden6791/dison/actions/workflows/ci.yml/badge.svg?branch=main" alt="CI" /></a>
  <a href="https://github.com/aiden6791/dison/actions/workflows/installer.yml"><img src="https://github.com/aiden6791/dison/actions/workflows/installer.yml/badge.svg?branch=main" alt="Installer" /></a>
  <a href="https://github.com/aiden6791/dison/actions/workflows/consumer-install.yml"><img src="https://github.com/aiden6791/dison/actions/workflows/consumer-install.yml/badge.svg?branch=main" alt="Consumer packages" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-Apache--2.0-3c685d?style=flat" alt="Apache 2.0" /></a>
  <img src="https://img.shields.io/badge/Node.js-22-3c685d?style=flat" alt="Node.js 22" />

  <p><a href="#installation">Installation</a> · <a href="#your-first-plugin">Quick start</a> · <a href="#sdk">SDK</a> · <a href="#documentation">Docs</a></p>
</div>

---

DISON runs independent TypeScript and JavaScript plugins on a single Discord connection. It handles plugin loading, lifecycle, dependencies, IPC, configuration, storage and recovery so that plugins can focus on their own features.

> **Pre-alpha:** Install from source today. Registry packages are not published; live Discord QA is pending.

## Installation

Requires [Node.js 22.12+ (22.x)](https://nodejs.org/) and Git. The installer uses the workspace's pinned pnpm version through npm, builds the runtime, and initializes a local operating directory. No global package installation or bot login is performed.

```sh
git clone https://github.com/aiden6791/dison.git
cd dison
```

**macOS / Linux**

```bash
./installer.sh
./dison.sh start --mock
```

**Windows (Command Prompt)**

```bat
installer.cmd
dison.cmd start --mock
```

In another terminal, run `./dison.sh status` or `dison.cmd status`. Use the corresponding `stop` command to shut down.

<details>
<summary>Runtime layout and live Discord setup</summary>

```text
.runtime/
├── dison.yml
├── .env
├── plugins/
├── plugin-data/
├── logs/
├── cache/
└── runtime/
```

For live mode, set `DISCORD_TOKEN` in `.runtime/.env`, configure intents and plugin grants in `dison.yml`, and start without `--mock`. Never commit your token. The installer preserves existing configuration and plugin data; stop the runtime before reinstalling. See [installation and operating guide](docs/INSTALLATION.md) and [live QA](docs/LIVE-QA.md).

</details>

## Your first plugin

Save as `.runtime/plugins/Hello.ts`.

```ts
/**
 * @name Hello
 * @version 1.0.0
 * @api 1
 * @permission discord.message.reply
 */
import { EmbedBuilder } from "discord.js";
import { Event, EventType, Listener, PluginBase } from "@dison/sdk";
import type { MessageCreateEvent } from "@dison/sdk";

class HelloListener extends Listener {
  @Event({ type: EventType.MessageCreate })
  public async onMessage(event: MessageCreateEvent): Promise<void> {
    const message = event.getMessage();

    if (message.getContent() === "!hello") {
      await message.reply({
        embeds: [new EmbedBuilder().setTitle("Hello from DISON").setColor(0x3c685d)],
      });
    }
  }
}

export default class Main extends PluginBase {
  protected onEnable(): void {
    this.getEventManager().registerListener(new HelloListener());
  }
}
```

Grant the plugin's requested capability in `.runtime/dison.yml`:

```yaml
pluginGrants:
  Hello:
    - discord.message.reply
```

Enable the required message intents for live Discord usage. Restart after configuration changes; use `plugin reload` to replace plugin workers without restarting the Gateway.

## SDK

| Module          | Features                                                |
| --------------- | ------------------------------------------------------- |
| Plugin          | Lifecycle, dependencies, three plugin formats           |
| Events          | Typed listeners and decorators                          |
| Commands        | Prefix commands, slash options, interaction handlers    |
| Discord         | Native discord.js builders and scoped adapter operations |
| Utilities       | Scheduler, configuration, data, services, logging       |
| Runtime         | Worker isolation, bounded recovery, reload, permissions  |

Use native discord.js builders directly. The Core provides the pinned runtime dependency and performs actual Discord operations.

```ts
import { Dison } from "@dison/sdk";
import { EmbedBuilder } from "discord.js";

const discord = Dison.getDiscord();

await discord.channels.send(channelId, {
  embeds: [new EmbedBuilder().setTitle("Hello")],
});
```

Use the adapter inside an active invocation with the required grant. The current API supports a bounded subset of discord.js operations, not unrestricted Client access.

[SDK reference](docs/specification/SDK.md) · [Native example](examples/NativeDiscord.ts) · [Interactive panel](examples/ControlPanel.ts)

## Plugin formats

| Format    | Usage                                  |
| --------- | -------------------------------------- |
| Script    | Single `.ts`, `.js` or `.mjs` file       |
| Directory | Compiled plugin with `plugin.yml`       |
| Archive   | Portable `.dison` package               |

Build directory plugins with the CLI and package them with `dison pack`. Copy the archive to `plugins/` and reload. [Plugin format reference](docs/specification/PLUGIN.md).

## Architecture

```mermaid
flowchart TD
    D["Discord"] <--> C["DISON Core / discord.js"]
    CLI["CLI"] --> C
    C <-->|IPC| A["Plugin A · SDK"]
    C <-->|IPC| B["Plugin B · SDK"]
    C <-->|IPC| E["Plugin C · SDK"]
```

One Core owns the bot token. Plugins run in separate workers with scoped IPC, permissions and generation-owned resources. Process separation provides fault isolation, not a security sandbox. Install only trusted plugins.

## Documentation

| Guide                                          | Description                          |
| ---------------------------------------------- | ------------------------------------ |
| [Installation](docs/INSTALLATION.md)           | Source installer and troubleshooting |
| [Running DISON](docs/RUNNING.md)                | Runtime and plugin workflow           |
| [SDK](docs/specification/SDK.md)                | Public API                           |
| [CLI](docs/specification/CLI.md)                | Command reference                    |
| [Architecture](docs/ARCHITECTURE.md)            | Runtime design                       |
| [Security](docs/specification/SECURITY.md)      | Capability model                     |
| [Roadmap](docs/ROADMAP.md)                      | Development and release scope       |

<details>
<summary>Development and future registry packages</summary>

```sh
pnpm install --frozen-lockfile
pnpm build
pnpm typecheck
pnpm lint
pnpm test
pnpm format:check
```

The workspace uses pnpm; npm and pnpm consumer installation is tested with packed artifacts. Planned packages are `@dison/core`, `@dison/sdk`, `@dison/cli` and `@dison/protocol`. Public npm installation is unavailable until publication.

</details>

---

<div align="center">
  <sub>Developed by NEWLINES · <a href="LICENSE">Apache License 2.0</a></sub>
</div>
