import assert from "node:assert/strict";
import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { Server, bootstrap } from "../packages/core/dist/index.js";
import { SqlDataStore } from "../packages/core/dist/storage/SqlDataStore.js";
import { PluginDataStore } from "../packages/core/dist/storage/PluginDataStore.js";

const sdk = new URL("../packages/sdk/dist/index.js", import.meta.url).href;

test("repeated reloads release workers and preserve SQL state", { timeout: 60000 }, async (t) => {
  const root = await mkdtemp(join(tmpdir(), "dison-reload-resources-"));
  const server = new Server(root);
  const dataRoot = join(root, "plugin-data");
  const trace = join(root, "worker-pids");
  t.after(async () => {
    await server.stop();
    await rm(root, { recursive: true, force: true });
  });
  await bootstrap(root);
  const directory = join(root, "plugins", "Lifecycle");
  await mkdir(directory);
  await writeFile(
    join(directory, "plugin.yml"),
    'name: Lifecycle\nversion: 1.0.0\napi: "1"\nmain: Main.mjs\n',
  );
  await writeFile(
    join(directory, "Main.mjs"),
    `
      import { PluginBase, Task } from ${JSON.stringify(sdk)};
      import { appendFileSync } from "node:fs";
      class Heartbeat extends Task {
        run() {}
      }
      export default class Main extends PluginBase {
        async onEnable() {
          const storage = this.getStorage();
          const count = await storage.setDefault("starts", 0);
          await storage.set("starts", count + 1);
          this.getScheduler().schedule(new Heartbeat(), 10, 10);
          appendFileSync(${JSON.stringify(trace)}, String(process.pid) + "\\n");
        }
      }
    `,
  );
  await server.start();
  const workerPids = async () => {
    const source = await readFile(trace, "utf8");
    return source.trim().split("\n").map(Number);
  };
  for (let cycle = 0; cycle < 12; cycle += 1) {
    const before = await workerPids();
    assert.equal(before.length, cycle + 1);
    assert.equal(server.getPluginStates().get("Lifecycle"), "enabled");
    assert.equal(server.getHealth().storage.pending, 0);
    await server.reloadPlugins();
    assert.throws(() => process.kill(before.at(-1), 0), { code: "ESRCH" });
  }
  const pids = await workerPids();
  assert.equal(pids.length, 13);
  assert.equal(server.getHealth().storage.pending, 0);
  await server.stop();
  assert.throws(() => process.kill(pids.at(-1), 0), { code: "ESRCH" });
  const store = new SqlDataStore(dataRoot, "sqlite", new PluginDataStore(dataRoot));
  try {
    assert.equal(await store.execute("Lifecycle", "plugin.storage.get", { key: "starts" }), 13);
  } finally {
    await store.close();
  }
});
