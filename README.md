<p align="center">
  <img src="apps/website/public/wordmark.png" alt="DISON by NEWLINES" width="340" />
</p>

<p align="center">
  <strong>Discord plugin framework for TypeScript and JavaScript.</strong><br />
  Built on discord.js.
</p>

<p align="center">
  <a href="https://github.com/aiden6791/dison/actions/workflows/ci.yml"><img src="https://github.com/aiden6791/dison/actions/workflows/ci.yml/badge.svg?branch=main" alt="CI" /></a>
  <a href="https://github.com/aiden6791/dison/actions/workflows/installer.yml"><img src="https://github.com/aiden6791/dison/actions/workflows/installer.yml/badge.svg?branch=main" alt="Installer" /></a>
  <a href="https://github.com/aiden6791/dison/actions/workflows/consumer-install.yml"><img src="https://github.com/aiden6791/dison/actions/workflows/consumer-install.yml/badge.svg?branch=main" alt="Package compatibility" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-Apache--2.0-3c685d" alt="Apache 2.0" /></a>
</p>

<p align="center">
  <b>English</b> · <a href="README.ko.md">한국어</a> · <a href="README.ja.md">日本語</a>
</p>

<p align="center">
  <a href="#installation">Installation</a> ·
  <a href="#quick-start">Quick start</a> ·
  <a href="#features">Features</a> ·
  <a href="#documentation">Documentation</a> ·
  <a href="https://github.com/aiden6791/dison/releases">Releases</a>
</p>

---

**DISON** (Discord Integration and Service Orchestration Network) runs independent plugins on a single Discord bot. It provides an object-oriented SDK, lifecycle management, dependency resolution and runtime utilities while delegating Discord operations to [discord.js](https://discord.js.org/).

## Installation

Requires [Node.js 22.12+ (22.x)](https://nodejs.org/) with npm, and Git.

**macOS / Linux** · [installer.sh](installer.sh)

```bash
git clone https://github.com/aiden6791/dison.git
cd dison
./installer.sh
./dison.sh start --mock
```

**Windows (Command Prompt)** · [installer.cmd](installer.cmd)

```bat
git clone https://github.com/aiden6791/dison.git
cd dison
installer.cmd
dison.cmd start --mock
```

The installer builds the runtime with locked dependencies and initializes `.runtime/`. No global pnpm installation or Discord token is required for mock mode.

[Download source](https://github.com/aiden6791/dison/archive/refs/heads/main.zip) · [Installation guide](docs/INSTALLATION.md)

> Source installation is available now. Public npm packages and a stable release are not yet published.

## Quick start

Create `.runtime/plugins/Hello.ts`:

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
        embeds: [new EmbedBuilder().setTitle("Hello from DISON")],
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

Merge the requested permission into `.runtime/dison.yml`:

```yaml
pluginGrants:
  Hello:
    - discord.message.reply
```

Configure `DISCORD_TOKEN` in `.runtime/.env` and enable the Guilds, GuildMessages and MessageContent intents in the runtime configuration. Enable the privileged Message Content intent in the Discord developer portal. Stop the mock runtime, then start without `--mock` and send `!hello` in the test guild. Live Discord verification remains pending; use a dedicated test bot.

<details>
<summary>Runtime commands</summary>

Run these with `./dison.sh` on macOS/Linux or `dison.cmd` on Windows.

| Command         | Description                     |
| --------------- | ------------------------------- |
| `start`         | Start the runtime in foreground |
| `status`        | Inspect Core and plugin states  |
| `plugin list`   | List plugins                    |
| `plugin reload` | Reload the installed plugin set |
| `stop`          | Stop the runtime                |

</details>

## Features

- **Native discord.js integration** — use its builders, constants and types with the DISON SDK and scoped Discord adapter.
- **Plugin API** — lifecycle hooks, typed events, commands, slash options and interaction handlers.
- **Plugin utilities** — scheduler, nested JSON/YAML configuration, SQLite/PostgreSQL key-value storage with atomic conditional transactions, services and logging.
- **Plugin distribution** — single-file scripts, compiled directories and portable `.dison` archives.
- **Runtime management** — independent workers, dependency ordering, reload, bounded recovery and explicit permissions.

[SDK reference](docs/specification/SDK.md) · [Storage](docs/specification/STORAGE.md) · [Discord adapter](docs/specification/DISCORD-ADAPTER.md) · [Native Discord example](examples/NativeDiscord.ts) · [Interactive panel example](examples/ControlPanel.ts)

## Architecture

```mermaid
flowchart TD
    Discord["Discord"] <--> Core["DISON Core / discord.js"]
    CLI["CLI"] --> Core
    Core <-->|IPC| A["Plugin A"]
    Core <-->|IPC| B["Plugin B"]
    Core <-->|IPC| C["Plugin C"]
```

One Core owns the bot connection. Plugins run in separate workers and communicate through validated IPC. The adapter supports a defined subset of Discord operations, not unrestricted Client access. Process isolation is not a security sandbox; install only trusted plugins.

## Documentation

| Guide                                          | Description                      |
| ---------------------------------------------- | -------------------------------- |
| [Installation](docs/INSTALLATION.md)           | Setup and troubleshooting        |
| [SDK](docs/specification/SDK.md)               | Plugin development               |
| [Plugin formats](docs/specification/PLUGIN.md) | Metadata and packaging           |
| [CLI](docs/specification/CLI.md)               | Runtime and development commands |
| [Architecture](docs/ARCHITECTURE.md)           | Runtime design                   |
| [Security](docs/specification/SECURITY.md)     | Capabilities and trust model     |
| [Roadmap](docs/ROADMAP.md)                     | Development and release scope    |

<details>
<summary>Contributing and building from source</summary>

```bash
pnpm install --frozen-lockfile
pnpm build
pnpm typecheck
pnpm lint
pnpm test
pnpm format:check
```

The repository uses pnpm. Packed consumer installations are tested with both npm and pnpm. See [development conventions](docs/CODE_STYLE.md) and [website source](apps/website/). The website includes a searchable API reference in English, Japanese, Korean, Russian and Spanish. Run `pnpm website:dev` and open the API reference from the navigation.

</details>

## License

[Apache License 2.0](LICENSE).

<p align="center">
  <sub>Developed by NEWLINES</sub>
</p>
