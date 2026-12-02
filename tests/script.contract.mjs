import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { Server, bootstrap } from "../packages/core/dist/index.js";
import { PluginLoader } from "../packages/core/dist/plugin/PluginLoader.js";
import { parseDocBlock } from "../packages/cli/dist/plugin/script.js";

function header(name) {
  return "/**\n * @name " + name + "\n * @version 1.0.0\n * @api 1\n */\n";
}

test("DocBlock rejects malformed, duplicate and unsupported metadata", () => {
  assert.equal(parseDocBlock(header("Valid")).name, "Valid");
  assert.throws(() => parseDocBlock("export default class Main {}"));
  assert.throws(() => parseDocBlock(header("Bad").replace("@api 1", "@api 1\n * @api 1")));
  assert.throws(() => parseDocBlock(header("Bad").replace("@api 1", "@api 2")));
  assert.deepEqual(
    parseDocBlock(header("Valid").replace("@api 1", "@api 1\n * @depend Other")).depend,
    ["Other"],
  );
  assert.throws(() => parseDocBlock(header("Bad").replace("@api 1", "@api 1\n * @unknown x")));
});

test("script formats load without changing source; cache integrity is verified", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "dison-scripts-"));
  const server = new Server(root);
  t.after(async () => {
    await server.stop();
    await rm(root, { recursive: true, force: true });
  });

  await bootstrap(root);
  const plugins = join(root, "plugins");
  const trace = join(root, "trace");
  const sources = new Map();

  for (const [extension, name] of [
    ["ts", "Typed"],
    ["js", "JavaScript"],
    ["mjs", "Module"],
  ]) {
    const annotation = extension === "ts" ? ": void" : "";
    const source =
      header(name) +
      'import { PluginBase } from "@dison/sdk";\n' +
      'import { appendFileSync } from "node:fs";\n' +
      "export default class Main extends PluginBase {\n" +
      "  onEnable()" +
      annotation +
      " { appendFileSync(" +
      JSON.stringify(trace) +
      ", " +
      JSON.stringify(name + "\n") +
      "); }\n}\n";
    const file = join(plugins, name + "." + extension);
    sources.set(file, source);
    await writeFile(file, source);
  }

  await writeFile(join(plugins, "Broken.ts"), header("Broken") + 'import "missing-package";');
  await writeFile(join(plugins, "Invalid.js"), "throw new Error('must not execute');");

  const loader = new PluginLoader(plugins);
  const errors = [];
  const discover = () =>
    loader.discover(async (name) => {
      errors.push(name);
    });
  const first = await discover();
  assert.deepEqual(
    first.map((plugin) => plugin.name),
    ["JavaScript", "Module", "Typed"],
  );
  assert.deepEqual(errors.sort(), ["Broken.ts", "Invalid.js"]);
  const second = await discover();
  assert.deepEqual(
    second.map((plugin) => plugin.entry),
    first.map((plugin) => plugin.entry),
  );
  assert.deepEqual(await new PluginLoader(plugins, { script: false }).discover(async () => {}), []);

  await server.start();
  assert.equal(server.getState(), "initialized");
  for (const plugin of first) {
    assert.equal(server.getPluginStates().get(plugin.name), "enabled");
  }
  assert.equal(await readFile(trace, "utf8"), "JavaScript\nModule\nTyped\n");
  await server.stop();

  for (const [file, source] of sources) {
    assert.equal(await readFile(file, "utf8"), source);
  }

  await writeFile(first[0].entry, "corrupt cache");
  const afterTamper = await discover();
  assert.equal(
    afterTamper.some((plugin) => plugin.name === "JavaScript"),
    false,
  );
  assert.equal(afterTamper.length, 2);
});
