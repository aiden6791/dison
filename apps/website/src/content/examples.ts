export const examples = [
  {
    id: "sdk",
    title: "Main.ts",
    code: `import { Event, EventType, Listener, PluginBase }
  from "@dison/sdk";
import type { MessageCreateEvent } from "@dison/sdk";

class PingListener extends Listener {
  @Event({ type: EventType.MessageCreate })
  public async onMessage(event: MessageCreateEvent) {
    const message = event.getMessage();
    if (message.getContent() === "!ping") {
      await message.reply("Pong!");
    }
  }
}

export default class Main extends PluginBase {
  protected onEnable(): void {
    this.getEventManager().registerListener(new PingListener());
  }
}`,
  },
  {
    id: "manifest",
    title: "plugin.yml",
    code: `name: HelloWorld
version: 1.0.0
api: "1"
main: dist/Main.mjs
permissions:
  - discord.message.reply`,
  },
  {
    id: "config",
    title: "dison.yml",
    code: `# Add to your existing dison.yml
pluginGrants:
  HelloWorld:
    - discord.message.reply`,
  },
] as const;

export const installCommands = `git clone https://github.com/aiden6791/dison.git
cd dison
pnpm install
pnpm build
pnpm dison init
pnpm dison start --mock`;
