import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { setTimeout as delay } from "node:timers/promises";

import { bootstrap } from "../packages/core/dist/index.js";
import { Logger } from "../packages/core/dist/logger/Logger.js";
import { PluginLoader } from "../packages/core/dist/plugin/PluginLoader.js";
import { PluginManager } from "../packages/core/dist/plugin/PluginManager.js";

test("a handler error keeps the plugin running and a hung handler restarts it", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "dison-handler-errors-"));
  await bootstrap(root);
  const grants = { Shaky: ["discord.message.reply"] };
  const manager = new PluginManager(new Logger(root), 1000, grants, undefined, {
    maxRestarts: 1,
    restartWindowMs: 60000,
  });
  t.after(async () => {
    await manager.stop();
    await rm(root, { recursive: true, force: true });
  });
  await writeFile(
    join(root, "plugins", "Shaky.ts"),
    `/**
 * @name Shaky
 * @version 1.0.0
 * @api 1
 * @permission discord.message.reply
 */
import { Command, PluginBase } from "@dison/sdk";
let count = 0;
class Count extends Command { async execute(context) { await context.reply(String(++count)); } }
class Oops extends Command { async execute() { throw new Error("bad quote"); } }
class Hang extends Command { async execute() { await new Promise(() => {}); } }
export default class Main extends PluginBase {
  onEnable() {
    this.getCommandManager().register(new Count("count", "count"));
    this.getCommandManager().register(new Oops("oops", "oops"));
    this.getCommandManager().register(new Hang("hang", "hang"));
  }
}`,
  );
  await manager.load(
    await new PluginLoader(join(root, "plugins")).discover(async (_, error) => {
      throw error;
    }),
  );
  await manager.enable();
  const run = (content) =>
    manager.dispatchMessage({ id: "1", channelId: "2", authorId: "3", content });
  const state = () => manager.getStates().get("Shaky");

  assert.deepEqual(await run("!count"), ["1"]);
  assert.deepEqual(await run("!oops"), []);
  assert.deepEqual(await run("!oops"), []);
  assert.equal(state(), "enabled");
  // The counter lives in worker memory, so "2" proves the worker was not restarted.
  assert.deepEqual(await run("!count"), ["2"]);
  assert.match(await readFile(join(root, "logs", "core.log"), "utf8"), /Shaky: .*bad quote/);

  await run("!hang");
  assert.equal(state(), "failed");
  const deadline = Date.now() + 8000;
  while (state() !== "enabled" && Date.now() < deadline) {
    await delay(50);
  }
  assert.equal(state(), "enabled");
  assert.deepEqual(await run("!count"), ["1"]);
});
