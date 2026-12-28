import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

import { Server, bootstrap } from "../packages/core/dist/index.js";
import { Bot } from "../packages/core/dist/discord/Bot.js";
import { DiscordResourceGateway } from "../packages/core/dist/discord/ResourceGateway.js";

const sdk = new URL("../packages/sdk/dist/index.js", import.meta.url).href;
const guildId = "12345678901234567";
const channelId = "22345678901234567";

test("each plugin uses only the bot its token names", { timeout: 30000 }, async (t) => {
  const root = await mkdtemp(join(tmpdir(), "dison-multi-bot-"));
  const sent = [];
  t.mock.method(Bot.prototype, "connect", async () => {});
  t.mock.method(Bot.prototype, "syncCommands", async function () {
    if (this.key) throw new Error("not in guild");
  });
  t.mock.method(DiscordResourceGateway.prototype, "sendBackground", async function (_g, _c, text) {
    sent.push([text, this.client]);
    return "32345678901234567";
  });
  const server = new Server(root, [], "main-token", {
    NEWS_BOT: "news-token",
    SHARED: "news-token",
    TYPO: "main-token",
  });
  t.after(async () => {
    await server.stop();
    await rm(root, { recursive: true, force: true });
  });
  await bootstrap(root);
  const names = ["Main", "News-Bot", "Shared"];
  let config = (await readFile(join(root, "dison.yml"), "utf8")) + "pluginGrants:\n";
  for (const name of names) {
    config += `  ${name}: [discord.background.send, discord.message.reply]\n`;
  }
  config += "backgroundChannels:\n";
  for (const name of names) {
    config += `  ${name}: [{ guildId: "${guildId}", channelId: "${channelId}" }]\n`;
    const directory = join(root, "plugins", name);
    await mkdir(directory);
    await writeFile(
      join(directory, "plugin.yml"),
      `name: ${name}\nversion: 1.0.0\napi: "1"\nmain: Main.mjs\npermissions: [discord.background.send, discord.message.reply]\n`,
    );
    await writeFile(
      join(directory, "Main.mjs"),
      `import { Command, Event, EventType, Listener, PluginBase } from ${JSON.stringify(sdk)};
      class Say extends Command {
        constructor() { super(${JSON.stringify(name.toLowerCase())}, "say"); }
        async execute(context) { await context.reply("command"); }
      }
      class Messages extends Listener {
        constructor(plugin) { super(); this.plugin = plugin; }
        async onMessage(event) {
          if (event.getMessage().getContent() === "hello") await this.plugin.getBackgroundMessenger().send("${guildId}", "${channelId}", "${name}");
          await event.getMessage().reply("${name}");
        }
      }
      Event({ type: EventType.MessageCreate })(Messages.prototype.onMessage, { static: false, private: false });
      export default class Main extends PluginBase {
        onEnable() {
          this.getCommandManager().register(new Say());
          this.getEventManager().registerListener(new Messages(this));
        }
      }`,
    );
  }
  await writeFile(join(root, "dison.yml"), config);
  await server.start();
  assert.equal(server.bots.length, 2);
  const [main, news] = server.bots.map((bot) => bot.client);
  const commands = (bot) =>
    server.plugins
      .getActionDefinitions(bot)
      .map(({ name }) => name)
      .sort();
  assert.deepEqual(commands(""), ["main"]);
  assert.deepEqual(commands("news_bot"), ["news-bot", "shared"]);

  // Both bots see the same guild message at once.
  const replies = [];
  const message = (via, content) => ({
    id: "42345678901234567",
    channelId,
    guildId,
    content,
    author: { id: "52345678901234567", bot: false, username: "user" },
    reply: async (payload) => replies.push(via + ":" + payload.content),
  });
  const emit = async (content, count) => {
    main.emit("messageCreate", message("main", content));
    news.emit("messageCreate", message("news", content));
    const deadline = Date.now() + 5000;
    while (replies.length < count && Date.now() < deadline) {
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
    await new Promise((resolve) => setTimeout(resolve, 200));
  };
  await emit("hello", 3);
  assert.deepEqual(replies.sort(), ["main:Main", "news:News-Bot", "news:Shared"]);
  assert.deepEqual(sent.map(([text, client]) => [text, client === news]).sort(), [
    ["Main", false],
    ["News-Bot", true],
    ["Shared", true],
  ]);
  replies.length = 0;
  await emit("!shared", 4);
  assert.deepEqual(replies.sort(), ["main:Main", "news:News-Bot", "news:Shared", "news:command"]);
  const log = await readFile(join(root, "logs", "core.log"), "utf8");
  assert.match(log, /DISCORD_TOKEN_TYPO: no plugin/);
  assert.match(log, /DISCORD_TOKEN_NEWS_BOT: slash commands not registered/);
  assert.doesNotMatch(log, /main-token|news-token/);
});
