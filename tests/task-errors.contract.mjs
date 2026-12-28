import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { setTimeout as delay } from "node:timers/promises";

import { Server, bootstrap } from "../packages/core/dist/index.js";
import { AsyncTask, ClosureTask, TaskScheduler } from "../packages/sdk/dist/index.js";

test("a repeating task survives failures and reports them once a minute", async () => {
  const reports = [];
  const scheduler = new TaskScheduler(async (message) => {
    reports.push(message);
  });
  scheduler.enable();
  let runs = 0;
  const repeating = scheduler.schedule(
    new ClosureTask(() => {
      runs += 1;
      if (runs < 3) throw new Error("feed\ndown");
    }),
    1,
    10,
  );
  class Broken extends AsyncTask {
    async onRun() {
      throw new Error("no handler");
    }
  }
  const once = scheduler.submitAsync(new Broken());
  const deadline = Date.now() + 5000;
  while (runs < 5 && Date.now() < deadline) await delay(5);
  assert.ok(runs >= 5);
  assert.equal(repeating.isActive(), true);
  assert.equal(once.isActive(), false);
  assert.deepEqual(reports.sort(), [
    "Task ClosureTask failed: feed down",
    "Task ClosureTask failed: no handler",
  ]);
  await scheduler.stop();
  assert.equal(repeating.isActive(), false);
});

test("task failures in a plugin reach the Core log", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "dison-task-errors-"));
  await bootstrap(root);
  await writeFile(
    join(root, "plugins", "Daily.ts"),
    `/**
 * @name Daily
 * @version 1.0.0
 * @api 1
 */
import { PluginBase, Task } from "@dison/sdk";
class NewsTask extends Task { run() { throw new Error("news site down"); } }
export default class Main extends PluginBase {
  onEnable() { this.getScheduler().schedule(new NewsTask(), 1, 20); }
}`,
  );
  const server = new Server(root);
  t.after(async () => {
    await server.stop();
    await rm(root, { recursive: true, force: true });
  });
  await server.start();
  const log = () => readFile(join(root, "logs", "core.log"), "utf8");
  const deadline = Date.now() + 5000;
  while (!(await log()).includes("news site down") && Date.now() < deadline) await delay(20);
  assert.match(await log(), /Daily.*Task NewsTask failed: news site down/);
});
