import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, writeFile, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { Server, bootstrap } from "../packages/core/dist/index.js";

const sdk = new URL("../packages/sdk/dist/index.js", import.meta.url).href;

async function createPlugin(root, name, body) {
  const directory = join(root, "plugins", name);
  await mkdir(directory, { recursive: true });
  await writeFile(
    join(directory, "plugin.yml"),
    `name: ${name}\nversion: 1.0.0\napi: "1"\nmain: Main.mjs\n`,
  );
  await writeFile(
    join(directory, "Main.mjs"),
    `import { PluginBase } from ${JSON.stringify(sdk)};\n${body}`,
  );
}

test("worker lifecycle and crash isolation", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "dison-runtime-"));
  const server = new Server(root);

  t.after(async () => {
    await server.stop();
    await rm(root, { recursive: true, force: true });
  });

  await bootstrap(root);

  const trace = join(root, "trace");
  await createPlugin(root, "Healthy", `
    import { appendFileSync } from "node:fs";
    export default class Main extends PluginBase {
      onLoad() { appendFileSync(${JSON.stringify(trace)}, "load\\n"); }
      onEnable() { appendFileSync(${JSON.stringify(trace)}, "enable\\n"); }
      onDisable() { appendFileSync(${JSON.stringify(trace)}, "disable\\n"); }
    }
  `);

  await createPlugin(root, "Broken", `
    export default class Main extends PluginBase {
      onLoad() { process.exit(2); }
    }
  `);

  await server.start();

  assert.equal(server.getState(), "initialized");
  assert.equal(server.getPluginStates().get("Healthy"), "enabled");
  assert.equal(server.getPluginStates().get("Broken"), "failed");

  await server.stop();

  assert.equal(await readFile(trace, "utf8"), "load\nenable\ndisable\n");
  assert.equal(server.getState(), "stopped");
});
