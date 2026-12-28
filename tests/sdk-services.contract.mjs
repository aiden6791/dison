import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { setTimeout as delay } from "node:timers/promises";

import { Server, bootstrap } from "../packages/core/dist/index.js";
import {
  AsyncTask,
  ClosureTask,
  Permission,
  PermissionSet,
  TaskScheduler,
} from "../packages/sdk/dist/index.js";
import { parseActionDefinition, parseResourceSnapshot } from "../packages/protocol/dist/index.js";

test("member permissions and typed slash declarations", () => {
  assert.equal(new PermissionSet("8").has(Permission.SendMessages), true);
  assert.equal(new PermissionSet("0").has(Permission.SendMessages), false);
  const options = [{ name: "count", description: "Count", type: "integer", required: true }];
  assert.deepEqual(
    parseActionDefinition({ kind: "command", name: "count", description: "Count", options })
      .options,
    options,
  );
  assert.throws(() =>
    parseActionDefinition({
      kind: "command",
      name: "count",
      description: "Count",
      options: [...options, ...options],
    }),
  );
  assert.equal(
    parseResourceSnapshot({
      kind: "role",
      id: "11111111111111111",
      guildId: "22222222222222222",
      name: "Member",
      color: 0,
      permissions: "8",
    }).name,
    "Member",
  );
});

test("plugin config, data, scheduler, services and logger persist through worker reload", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "dison-sdk-services-"));
  const server = new Server(root);
  t.after(async () => {
    await server.stop();
    await rm(root, { recursive: true, force: true });
  });
  await bootstrap(root);
  await writeFile(
    join(root, "plugins", "Utility.ts"),
    [
      "/**",
      " * @name Utility",
      " * @version 1.0.0",
      " * @api 1",
      " */",
      'import { PluginBase, Task } from "@dison/sdk";',
      'class Tick extends Task { constructor(plugin) { super(); this.plugin = plugin; } async run() { await this.plugin.getData().set("tick", true); } }',
      'export default class Main extends PluginBase { async onLoad() { await this.getConfig().setDefault("name", "original"); } async onEnable() { this.getServiceManager().register("counter", { value: 1 }); const count = await this.getData().get("starts") ?? 0; await this.getData().set("starts", count + this.getServiceManager().get("counter").value); await this.getLogger().info("utility enabled"); this.getScheduler().schedule(new Tick(this), 20); } async onDisable() { await this.getData().set("stopped", true); } }',
    ].join("\n"),
  );
  await server.start();
  assert.equal(server.getPluginStates().get("Utility"), "enabled");
  const path = join(root, "plugin-data", "utility", "data.json");
  const deadline = Date.now() + 3000;
  while (Date.now() < deadline && !JSON.parse(await readFile(path, "utf8")).tick) {
    await delay(25);
  }
  assert.equal(JSON.parse(await readFile(path, "utf8")).tick, true);
  await server.reloadPlugins();
  await server.stop();
  const data = JSON.parse(await readFile(path, "utf8"));
  assert.equal(data.starts, 2);
  assert.equal(data.stopped, true);
  assert.equal(
    JSON.parse(await readFile(join(root, "plugin-data", "utility", "config.json"), "utf8")).name,
    "original",
  );
  assert.match(await readFile(join(root, "logs", "core.log"), "utf8"), /utility enabled/);
});

test("closure and async tasks report results and skip callbacks after stop", async () => {
  const scheduler = new TaskScheduler();
  scheduler.enable();
  const events = [];

  scheduler.schedule(new ClosureTask(() => events.push("closure")), 1);

  class Sum extends AsyncTask {
    async onRun() {
      return 1 + 2;
    }
    onCompletion(result) {
      events.push(`sum:${result}`);
    }
  }
  class Fail extends AsyncTask {
    async onRun() {
      throw new Error("boom");
    }
    onError(error) {
      events.push(`error:${error.message}`);
    }
  }
  scheduler.submitAsync(new Sum());
  scheduler.submitAsync(new Fail());
  await delay(20);
  assert.deepEqual(events.sort(), ["closure", "error:boom", "sum:3"]);

  let release;
  class Slow extends AsyncTask {
    async onRun() {
      await new Promise((resolve) => {
        release = resolve;
      });
      return "late";
    }
    onCompletion(result) {
      events.push(result);
    }
  }
  const handler = scheduler.submitAsync(new Slow());
  await delay(10);
  const stopped = scheduler.stop();
  release();
  await stopped;
  assert.equal(handler.isActive(), false);
  assert.equal(events.includes("late"), false);
  assert.throws(() => scheduler.submitAsync(new Sum()));
});
