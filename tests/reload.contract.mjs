import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { Server, bootstrap } from "../packages/core/dist/index.js";

test("reload preserves running generations on invalid preflight and replaces valid generations", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "dison-reload-"));
  const server = new Server(root);
  t.after(async () => {
    await server.stop();
    await rm(root, { recursive: true, force: true });
  });
  await bootstrap(root);
  const source = join(root, "plugins", "Reload.ts");
  const trace = join(root, "trace");
  const plugin = (version) =>
    [
      "/**",
      " * @name Reload",
      " * @version 1.0.0",
      " * @api 1",
      " */",
      'import { PluginBase } from "@dison/sdk";',
      'import { appendFileSync } from "node:fs";',
      "export default class Main extends PluginBase {",
      "  onEnable() { appendFileSync(" +
        JSON.stringify(trace) +
        ", " +
        JSON.stringify(version + "+\n") +
        "); }",
      "  onDisable() { appendFileSync(" +
        JSON.stringify(trace) +
        ", " +
        JSON.stringify(version + "-\n") +
        "); }",
      "}",
    ].join("\n");
  await writeFile(source, plugin("old"));
  await server.start();
  await writeFile(source, "invalid script");
  await assert.rejects(server.reloadPlugins(), /preflight/);
  assert.equal(server.getPluginStates().get("Reload"), "enabled");
  assert.equal(await readFile(trace, "utf8"), "old+\n");
  await writeFile(source, plugin("new"));
  const reload = server.reloadPlugins();
  await assert.rejects(server.reloadPlugins(), /not available/);
  assert.deepEqual(await reload, { Reload: "enabled" });
  assert.equal(await readFile(trace, "utf8"), "old+\nold-\nnew+\n");
  const interrupted = assert.rejects(server.reloadPlugins(), /preflight|stopping/);
  await Promise.all([server.stop(), interrupted]);
  assert.equal(server.getState(), "stopped");
  assert.equal(await readFile(trace, "utf8"), "old+\nold-\nnew+\nnew-\n");
});

test("configured shutdown deadline terminates a hung worker", { timeout: 10000 }, async (t) => {
  const root = await mkdtemp(join(tmpdir(), "dison-deadline-"));
  const server = new Server(root);
  t.after(async () => {
    await server.stop();
    await rm(root, { recursive: true, force: true });
  });
  await bootstrap(root);
  const config = join(root, "dison.yml");
  await writeFile(
    config,
    (await readFile(config, "utf8")).replace("shutdownTimeoutMs: 10000", "shutdownTimeoutMs: 200"),
  );
  await writeFile(
    join(root, "plugins", "Hung.mjs"),
    [
      "/**",
      " * @name Hung",
      " * @version 1.0.0",
      " * @api 1",
      " */",
      'import { PluginBase } from "@dison/sdk";',
      "export default class Main extends PluginBase { onDisable() { while (true) {} } }",
    ].join("\n"),
  );
  await server.start();
  const start = Date.now();
  await server.stop();
  assert.ok(Date.now() - start < 3000);
  assert.equal(server.getState(), "stopped");
});
