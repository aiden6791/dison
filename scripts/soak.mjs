import assert from "node:assert/strict";
import { appendFile, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { execFileSync } from "node:child_process";

import { waitForMetric } from "./soak-metric.mjs";
import { Server, bootstrap } from "../packages/core/dist/index.js";
import { SqlDataStore } from "../packages/core/dist/storage/SqlDataStore.js";
import { PluginDataStore } from "../packages/core/dist/storage/PluginDataStore.js";

const seconds = Number(process.argv[2] ?? 30);
const evidence = process.argv[3];
assert.ok(Number.isSafeInteger(seconds) && seconds >= 10 && seconds <= 86400);
assert.ok(process.argv.length <= 4, "Usage: qa:soak [seconds] [new evidence file]");
if (evidence) {
  await writeFile(evidence, "", { flag: "wx", mode: 0o600 });
}
const commit = execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim();
const root = await mkdtemp(join(tmpdir(), "dison-soak-"));
const server = new Server(root);
const metric = join(root, "metric.json");
const dataRoot = join(root, "plugin-data");
const sdk = new URL("../packages/sdk/dist/index.js", import.meta.url).href;
const sampleMs = seconds <= 60 ? 1000 : 5000;
const reloadMs = seconds <= 60 ? 10000 : 300000;
let stopped = false;
let lastPid;
let lastCount = 0;
let reloads = 0;
let samples = 0;
let peakCoreRss = 0;
let peakWorkerRss = 0;
let firstCoreRss;
let firstWorkerRss;

async function emit(kind, details) {
  const line = JSON.stringify({ time: new Date().toISOString(), kind, ...details });
  console.log(line);
  if (evidence) {
    await appendFile(evidence, line + "\n");
  }
}

function assertExited(pid) {
  assert.throws(() => process.kill(pid, 0), { code: "ESRCH" });
}

function readMetric(previousPid) {
  return waitForMetric(async () => JSON.parse(await readFile(metric, "utf8")), previousPid);
}

try {
  await emit("start", { commit, seconds, node: process.version, platform: process.platform });
  await bootstrap(root);
  const directory = join(root, "plugins", "Soak");
  await mkdir(directory);
  await writeFile(
    join(directory, "plugin.yml"),
    'name: Soak\nversion: 1.0.0\napi: "1"\nmain: Main.mjs\n',
  );
  await writeFile(
    join(directory, "Main.mjs"),
    `
      import { PluginBase, Task } from ${JSON.stringify(sdk)};
      import { readFile, rename, writeFile } from "node:fs/promises";
      const path = ${JSON.stringify(metric)};
      class Pulse extends Task {
        constructor(plugin) {
          super();
          this.plugin = plugin;
        }
        async run() {
          const storage = this.plugin.getStorage();
          const count = await storage.setDefault("count", 0);
          await storage.transaction([
            { op: "expect", key: "count", value: count },
            { op: "set", key: "count", value: count + 1 }
          ]);
          await writeFile(path + ".tmp", JSON.stringify({
            pid: process.pid, count: count + 1, memory: process.memoryUsage()
          }));
          await rename(path + ".tmp", path);
        }
      }
      export default class Main extends PluginBase {
        async onEnable() {
          const stored = await this.getStorage().setDefault("count", 0);
          let expected = 0;
          try {
            const previous = JSON.parse(await readFile(path, "utf8"));
            expected = previous.count;
          } catch (error) {
            if (error.code !== "ENOENT") {
              throw error;
            }
          }
          if (expected !== stored) {
            throw new Error("Worker handoff lost the last committed count");
          }
          this.getScheduler().schedule(new Pulse(this), 10, 100);
        }
      }
    `,
  );
  await server.start();
  const start = Date.now();
  let nextReload = start + reloadMs;
  while (Date.now() - start < seconds * 1000) {
    const current = await readMetric();
    const health = server.getHealth();
    assert.equal(health.state, "initialized");
    assert.equal(health.plugins.Soak, "enabled");
    assert.equal(health.storage.driver, "sqlite");
    assert.notEqual(health.storage.lastOutcome, "error");
    assert.ok(current.count > lastCount, "Worker stopped making durable progress");
    if (lastPid !== undefined) {
      assert.equal(current.pid, lastPid, "Unexpected worker replacement");
    }
    lastPid = current.pid;
    lastCount = current.count;
    samples += 1;
    firstCoreRss ??= health.memory.rss;
    firstWorkerRss ??= current.memory.rss;
    peakCoreRss = Math.max(peakCoreRss, health.memory.rss);
    peakWorkerRss = Math.max(peakWorkerRss, current.memory.rss);
    await emit("sample", {
      elapsedMs: Date.now() - start,
      generation: reloads,
      count: lastCount,
      coreMemory: health.memory,
      workerMemory: current.memory,
      storagePending: health.storage.pending,
      pluginState: health.plugins.Soak,
    });
    if (Date.now() >= nextReload) {
      const previous = lastPid;
      await server.reloadPlugins();
      assertExited(previous);
      const replacement = await readMetric(previous);
      assert.ok(replacement.count > lastCount);
      lastCount = replacement.count;
      lastPid = replacement.pid;
      reloads += 1;
      nextReload = Date.now() + reloadMs;
      await emit("reload", { reloads });
    }
    await delay(sampleMs);
  }
  await server.stop();
  stopped = true;
  const finalMetric = await readMetric();
  assertExited(finalMetric.pid);
  const store = new SqlDataStore(dataRoot, "sqlite", new PluginDataStore(dataRoot));
  let durable;
  try {
    durable = await store.execute("Soak", "plugin.storage.get", { key: "count" });
  } finally {
    await store.close();
  }
  assert.equal(finalMetric.pid, lastPid);
  assert.ok(finalMetric.count >= lastCount);
  assert.equal(durable, finalMetric.count);
  assert.equal(server.getState(), "stopped");
  await assert.rejects(readFile(join(root, "runtime", "core.lock")), { code: "ENOENT" });
  await emit("pass", {
    elapsedMs: Date.now() - start,
    samples,
    reloads,
    durable,
    firstCoreRss,
    peakCoreRss,
    firstWorkerRss,
    peakWorkerRss,
    mockOnly: true,
  });
} catch (error) {
  await emit("fail", { message: error instanceof Error ? error.message : "Unknown failure" });
  throw error;
} finally {
  if (!stopped) {
    await server.stop();
  }
  await rm(root, { recursive: true, force: true });
}
