import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { bootstrap } from "../packages/core/dist/index.js";
import { Logger } from "../packages/core/dist/logger/Logger.js";
import { PluginLoader } from "../packages/core/dist/plugin/PluginLoader.js";
import { PluginManager } from "../packages/core/dist/plugin/PluginManager.js";

test("command and component actions route through capability-checked worker IPC", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "dison-action-"));
  await bootstrap(root);
  const manager = new PluginManager(new Logger(root), 5000, {
    Actions: ["discord.message.reply", "discord.interaction.reply"],
  });
  t.after(async () => {
    await manager.stop();
    await rm(root, { recursive: true, force: true });
  });
  await writeFile(
    join(root, "plugins", "Actions.ts"),
    [
      "/**",
      " * @name Actions",
      " * @version 1.0.0",
      " * @api 1",
      " * @permission discord.message.reply",
      " * @permission discord.interaction.reply",
      " */",
      'import { PluginBase, Command, InteractionHandler } from "@dison/sdk";',
      'class Ping extends Command { async execute(context) { await context.reply(context.getKind() + ":" + context.getArgs().join(",")); } }',
      'class Component extends InteractionHandler { async execute(context) { await context.reply(context.getKind() + ":" + (context.getField("text") ?? context.getValues().join(","))); } }',
      'export default class Main extends PluginBase { onEnable() { this.getCommandManager().register(new Ping("ping", "Ping")); this.getInteractionManager().registerAll([new Component("button", "demo"), new Component("select", "demo"), new Component("modal", "demo")]); } }',
    ].join("\n"),
  );
  const loader = new PluginLoader(join(root, "plugins"));
  await manager.load(
    await loader.discover(async (_, error) => {
      throw error;
    }),
  );
  await manager.enable();
  assert.equal(manager.getStates().get("Actions"), "enabled");
  assert.equal(manager.getActionDefinitions().length, 4);
  assert.deepEqual(
    await manager.dispatchMessage({ id: "1", channelId: "2", authorId: "3", content: "!ping a b" }),
    ["message:a,b"],
  );
  const base = {
    name: "ping",
    userId: "3",
    channelId: "2",
    guildId: null,
    args: [],
    values: [],
    fields: {},
  };
  assert.deepEqual(await manager.dispatchInteraction({ ...base, kind: "slash" }), ["slash:"]);
  assert.deepEqual(await manager.dispatchInteraction({ ...base, kind: "button", name: "demo" }), [
    "button:",
  ]);
  assert.deepEqual(
    await manager.dispatchInteraction({ ...base, kind: "select", name: "demo", values: ["one"] }),
    ["select:one"],
  );
  assert.deepEqual(
    await manager.dispatchInteraction({
      ...base,
      kind: "modal",
      name: "demo",
      fields: { text: "hello" },
    }),
    ["modal:hello"],
  );
  await assert.rejects(manager.dispatchInteraction({ ...base, kind: "button", name: "missing" }));
  await manager.stop();
  assert.equal(manager.getActionDefinitions().length, 0);
});
