import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { setTimeout as delay } from "node:timers/promises";

import { Server, bootstrap } from "../packages/core/dist/index.js";
import { resolveDependencies } from "../packages/core/dist/plugin/DependencyGraph.js";

function manifest(name, depend = [], softdepend = []) {
  return { name, depend, softdepend, entry: "unused", version: "1.0.0", permissions: [] };
}

test("dependency graph rejects cycles and missing requirements, orders optional dependencies", () => {
  const { ordered, rejected } = resolveDependencies([
    manifest("A", ["Z"]),
    manifest("Z"),
    manifest("Optional", [], ["NotInstalled"]),
    manifest("CycleA", ["CycleB"]),
    manifest("CycleB", ["CycleA"]),
    manifest("Missing", ["None"]),
    manifest("Transitive", ["Missing"]),
  ]);
  assert.deepEqual(
    ordered.map((item) => item.name),
    ["Z", "A", "Optional"],
  );
  assert.deepEqual([...rejected.keys()].sort(), ["CycleA", "CycleB", "Missing", "Transitive"]);
});

test(
  "dependencies start in order and crash recovery re-enables blocked dependents",
  { timeout: 20000 },
  async (t) => {
    const root = await mkdtemp(join(tmpdir(), "dison-dependency-"));
    const server = new Server(root);
    t.after(async () => {
      await server.stop();
      await rm(root, { recursive: true, force: true });
    });
    await bootstrap(root);
    const trace = join(root, "trace");
    const crash = join(root, "crash");
    async function script(name, dependencies, body) {
      await writeFile(
        join(root, "plugins", name + ".mjs"),
        [
          "/**",
          " * @name " + name,
          " * @version 1.0.0",
          " * @api 1",
          ...dependencies.map((dep) => " * @depend " + dep),
          " */",
          'import { PluginBase } from "@dison/sdk";',
          'import { appendFileSync, existsSync, writeFileSync } from "node:fs";',
          "export default class Main extends PluginBase {",
          "  onEnable() { appendFileSync(" +
            JSON.stringify(trace) +
            ", " +
            JSON.stringify(name + "+\n") +
            ");" +
            body +
            " }",
          "  onDisable() { appendFileSync(" +
            JSON.stringify(trace) +
            ", " +
            JSON.stringify(name + "-\n") +
            "); }",
          "}",
        ].join("\n"),
      );
    }
    await script(
      "Z",
      [],
      "if (!existsSync(" +
        JSON.stringify(crash) +
        ")) { writeFileSync(" +
        JSON.stringify(crash) +
        ", 'x'); setTimeout(() => process.exit(2), 300); }",
    );
    await script("A", ["Z"], "");
    await server.start();
    const deadline = Date.now() + 10000;
    while (Date.now() < deadline) {
      const traceText = await readFile(trace, "utf8");
      if (traceText.split("Z+\n").length === 3 && server.getPluginStates().get("A") === "enabled") {
        break;
      }
      await delay(100);
    }
    assert.equal(server.getPluginStates().get("Z"), "enabled");
    assert.equal(server.getPluginStates().get("A"), "enabled");
    assert.equal(await readFile(trace, "utf8"), "Z+\nA+\nZ+\nA+\n");
    await server.stop();
    assert.equal(await readFile(trace, "utf8"), "Z+\nA+\nZ+\nA+\nA-\nZ-\n");
  },
);
