import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { bootstrap } from "../packages/core/dist/index.js";
import { Logger } from "../packages/core/dist/logger/Logger.js";
import { PluginLoader } from "../packages/core/dist/plugin/PluginLoader.js";
import { PluginManager } from "../packages/core/dist/plugin/PluginManager.js";

test("additional events and dependency-scoped remote services use real workers", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "dison-events-service-"));
  await bootstrap(root);
  const manager = new PluginManager(new Logger(root), 5000, {
    Consumer: ["discord.interaction.reply"],
  });
  manager.setDataRoot(join(root, "plugin-data"));
  t.after(async () => {
    await manager.stop();
    await rm(root, { recursive: true, force: true });
  });
  await writeFile(
    join(root, "plugins", "Provider.ts"),
    [
      "/**",
      " * @name Provider",
      " * @version 1.0.0",
      " * @api 1",
      " */",
      'import { PluginBase } from "@dison/sdk";',
      'export default class Main extends PluginBase { onEnable() { this.getServiceManager().provide("counter", (method, input) => { if (method !== "double") throw new Error("method"); return input * 2; }); } }',
    ].join("\n"),
  );
  await writeFile(
    join(root, "plugins", "Consumer.ts"),
    [
      "/**",
      " * @name Consumer",
      " * @version 1.0.0",
      " * @api 1",
      " * @depend Provider",
      " * @permission discord.interaction.reply",
      " */",
      'import { PluginBase, Command, Event, EventType, Listener } from "@dison/sdk";',
      'class Count extends Command { constructor(plugin) { super("count", "Count"); this.plugin = plugin; } async execute(ctx) { await ctx.reply(String(await this.plugin.getServiceManager().call("Provider", "counter", "double", 6))); } }',
      'class Events extends Listener { constructor(plugin) { super(); this.plugin = plugin; } @Event({ type: EventType.GuildMemberAdd }) async onJoin(event) { await this.plugin.getData().set("member", event.getUserId()); } @Event({ type: EventType.MessageDelete }) async onDelete(event) { await this.plugin.getData().set("deleted", event.getMessageId()); } }',
      "export default class Main extends PluginBase { onEnable() { this.getCommandManager().register(new Count(this)); this.getEventManager().registerListener(new Events(this)); } }",
    ].join("\n"),
  );
  await manager.load(
    await new PluginLoader(join(root, "plugins")).discover(async (_, error) => {
      throw error;
    }),
  );
  await manager.enable();
  const guildId = "11111111111111111";
  const userId = "22222222222222222";
  const channelId = "33333333333333333";
  const id = "44444444444444444";
  await manager.dispatchEvent({ type: "guildMemberAdd", guildId, userId, username: "tester" });
  await manager.dispatchEvent({ type: "messageDelete", guildId, channelId, id });
  assert.deepEqual(
    JSON.parse(await readFile(join(root, "plugin-data", "consumer", "data.json"), "utf8")),
    { member: userId, deleted: id },
  );
  assert.deepEqual(
    await manager.dispatchInteraction({
      kind: "slash",
      name: "count",
      guildId,
      userId,
      channelId,
      args: [],
      values: [],
      fields: {},
    }),
    ["12"],
  );
  assert.equal(manager.getStates().get("Provider"), "enabled");
  assert.equal(manager.getStates().get("Consumer"), "enabled");
});
