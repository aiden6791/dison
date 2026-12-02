import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { setTimeout as delay } from "node:timers/promises";

import { bootstrap } from "../packages/core/dist/index.js";
import { Logger } from "../packages/core/dist/logger/Logger.js";
import { PluginLoader } from "../packages/core/dist/plugin/PluginLoader.js";
import { PluginManager } from "../packages/core/dist/plugin/PluginManager.js";

function script(name, body, permissions = []) {
  return [
    "/**",
    " * @name " + name,
    " * @version 1.0.0",
    " * @api 1",
    ...permissions.map((permission) => " * @permission " + permission),
    " */",
    'import { Command, PluginBase } from "@dison/sdk";',
    body,
  ].join("\n");
}

test("parallel action replies preserve delivery order", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "dison-reply-order-"));
  await bootstrap(root);
  const manager = new PluginManager(new Logger(root), 5000, {
    Parallel: ["discord.interaction.reply"],
  });
  t.after(async () => {
    await manager.stop();
    await rm(root, { recursive: true, force: true });
  });
  await writeFile(
    join(root, "plugins", "Parallel.ts"),
    script(
      "Parallel",
      'class Ping extends Command { async execute(context) { await Promise.all([context.reply("first"), context.reply("second")]); } } export default class Main extends PluginBase { onEnable() { this.getCommandManager().register(new Ping("ping", "Ping")); } }',
      ["discord.interaction.reply"],
    ),
  );
  await manager.load(
    await new PluginLoader(join(root, "plugins")).discover(async (_, error) => {
      throw error;
    }),
  );
  await manager.enable();
  let active = 0;
  const replies = await manager.dispatchInteraction(
    {
      kind: "slash",
      name: "ping",
      userId: "1",
      channelId: "2",
      guildId: null,
      args: [],
      values: [],
      fields: {},
    },
    async (content) => {
      active++;
      assert.equal(active, 1);
      await delay(content === "first" ? 50 : 1);
      active--;
    },
  );
  assert.deepEqual(replies, ["first", "second"]);
});

test(
  "worker transport failure during dispatch recovers and respects restart limit",
  { timeout: 15000 },
  async (t) => {
    const root = await mkdtemp(join(tmpdir(), "dison-dispatch-crash-"));
    await bootstrap(root);
    const manager = new PluginManager(new Logger(root), 5000, {}, undefined, {
      maxRestarts: 1,
      restartWindowMs: 60000,
    });
    t.after(async () => {
      await manager.stop();
      await rm(root, { recursive: true, force: true });
    });
    await writeFile(
      join(root, "plugins", "Crash.ts"),
      script(
        "Crash",
        'class Crash extends Command { execute() { process.exit(2); } } export default class Main extends PluginBase { onEnable() { this.getCommandManager().register(new Crash("crash", "Crash")); } }',
      ),
    );
    await manager.load(
      await new PluginLoader(join(root, "plugins")).discover(async (_, error) => {
        throw error;
      }),
    );
    await manager.enable();
    const message = { id: "1", channelId: "2", authorId: "3", content: "!crash" };
    await manager.dispatchMessage(message);
    assert.equal(manager.getStates().get("Crash"), "failed");
    const deadline = Date.now() + 8000;
    while (manager.getStates().get("Crash") !== "enabled" && Date.now() < deadline) {
      await delay(50);
    }
    assert.equal(manager.getStates().get("Crash"), "enabled");
    await manager.dispatchMessage(message);
    assert.equal(manager.getStates().get("Crash"), "quarantined");
    assert.equal(manager.hasAction("command", "crash"), false);
  },
);

test("candidate limit rejects before any script compilation or cache creation", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "dison-candidate-limit-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const plugins = join(root, "plugins");
  await mkdir(plugins);
  for (let index = 0; index < 129; index++) {
    await writeFile(join(plugins, index + ".ts"), "invalid");
  }
  let rejected = 0;
  await assert.rejects(
    new PluginLoader(plugins).discover(async () => {
      rejected++;
    }),
    /count exceeds/,
  );
  assert.equal(rejected, 0);
});
