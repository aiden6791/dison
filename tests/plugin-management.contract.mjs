import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { Server, bootstrap, managePackage } from "../packages/core/dist/index.js";
import { packPlugin } from "../packages/cli/dist/plugin/archive.js";

test("individual plugin management preserves unrelated generations and persistent disable policy", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "dison-manage-"));
  const server = new Server(root);
  t.after(async () => {
    await server.stop();
    await rm(root, { recursive: true, force: true });
  });
  await bootstrap(root);
  const trace = join(root, "trace");
  const source = (name, version, dependency = "") =>
    [
      "/**",
      " * @name " + name,
      " * @version " + version,
      " * @api 1",
      ...(dependency ? [" * @depend " + dependency] : []),
      " */",
      'import { PluginBase } from "@dison/sdk";',
      'import { appendFileSync } from "node:fs";',
      "export default class Main extends PluginBase {",
      "onEnable() { appendFileSync(" +
        JSON.stringify(trace) +
        "," +
        JSON.stringify(name + "+" + version + "\n") +
        "); }",
      "onDisable() { appendFileSync(" +
        JSON.stringify(trace) +
        "," +
        JSON.stringify(name + "-" + version + "\n") +
        "); }",
      "}",
    ].join("\n");
  for (const [name, depend] of [
    ["Alpha", ""],
    ["Beta", "Alpha"],
    ["Other", ""],
  ]) {
    await writeFile(join(root, "plugins", name + ".ts"), source(name, "1.0.0", depend));
  }
  await server.start();
  const other = server.getHealth().details.find((entry) => entry.name === "Other").generation;
  await assert.rejects(server.managePlugin("disable", "Alpha"), /dependents/);
  await server.managePlugin("disable", "Beta");
  await server.managePlugin("disable", "Alpha");
  await assert.rejects(server.managePlugin("enable", "Beta"), /dependencies/);
  assert.equal(server.getPluginStates().get("Other"), "enabled");
  assert.equal(
    server.getHealth().details.find((entry) => entry.name === "Other").generation,
    other,
  );
  await server.managePlugin("enable", "Alpha");
  await writeFile(join(root, "plugins", "Alpha.ts"), source("Alpha", "1.1.0"));
  await server.managePlugin("reload", "Alpha");
  assert.equal(server.getHealth().details.find((entry) => entry.name === "Alpha").version, "1.1.0");
  assert.equal(
    server.getHealth().details.find((entry) => entry.name === "Other").generation,
    other,
  );
  await server.reloadPlugins();
  assert.equal(server.getPluginStates().get("Beta"), "disabled");
  await server.stop();
  await server.start();
  assert.equal(server.getPluginStates().get("Beta"), "disabled");
  await server.managePlugin("enable", "Beta");
  assert.equal(server.getPluginStates().get("Beta"), "enabled");
  assert.match(await readFile(trace, "utf8"), /Alpha-1\.0\.0\nAlpha\+1\.1\.0/);
});

test("offline archives install, update, rollback and uninstall with data preservation", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "dison-package-"));
  const server = new Server(root);
  t.after(async () => {
    await server.stop();
    await rm(root, { recursive: true, force: true });
  });
  await bootstrap(root);
  const source = join(root, "source");
  await mkdir(join(source, "dist"), { recursive: true });
  await writeFile(
    join(source, "dist", "Main.mjs"),
    'import { PluginBase } from "@dison/sdk"; export default class Main extends PluginBase {}',
  );
  async function pack(version) {
    await writeFile(
      join(source, "plugin.yml"),
      "name: Packed\nversion: " + version + "\napi: '1'\nmain: dist/Main.mjs\n",
    );
    return packPlugin(source, join(root, version + ".dison"));
  }
  const first = await pack("1.0.0");
  const second = await pack("2.0.0");
  await managePackage(root, "install", first);
  await assert.rejects(managePackage(root, "install", first));
  await server.start();
  assert.equal(server.getPluginStates().get("Packed"), "enabled");
  await assert.rejects(managePackage(root, "update", second), /lock/);
  await server.stop();
  const data = join(root, "plugin-data", "keep.json");
  await writeFile(data, '{"preserved":true}');
  const updated = await managePackage(root, "update", second);
  assert.equal(updated.version, "2.0.0");
  const backups = await managePackage(root, "backups", "Packed");
  assert.equal(backups.backups[0].digest, updated.previous);
  const rollback = await managePackage(root, "rollback", "Packed", updated.previous);
  assert.equal(rollback.version, "1.0.0");
  await server.start();
  assert.equal(server.getHealth().details[0].version, "1.0.0");
  await server.stop();
  await managePackage(root, "uninstall", "Packed");
  assert.equal(await readFile(data, "utf8"), '{"preserved":true}');
  await server.start();
  assert.equal(server.getPluginStates().size, 0);
});
