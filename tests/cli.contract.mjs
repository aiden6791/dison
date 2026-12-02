import assert from "node:assert/strict";
import { execFile, spawn } from "node:child_process";
import { mkdtemp, readFile, rename, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { test } from "node:test";
import { setTimeout as delay } from "node:timers/promises";

const execute = promisify(execFile);
const cli = fileURLToPath(new URL("../packages/cli/dist/main.js", import.meta.url));

function run(root, ...args) {
  return execute(process.execPath, [cli, "--root", root, ...args], { timeout: 15000 });
}

async function waitForStatus(root, child) {
  const deadline = Date.now() + 15000;

  while (Date.now() < deadline) {
    if (child.exitCode !== null) {
      throw new Error("Core exited before readiness");
    }

    try {
      return JSON.parse((await run(root, "status")).stdout);
    } catch {
      await delay(100);
    }
  }

  throw new Error("Core readiness timeout");
}

test(
  "CLI scaffolds and builds a plugin, controls Core and stops it",
  { timeout: 45000 },
  async (t) => {
    const root = await mkdtemp(join(tmpdir(), "dison-cli-"));
    let child;
    let exited;

    t.after(async () => {
      if (child && child.exitCode === null && child.signalCode === null) {
        child.kill("SIGTERM");
        await exited;
      }

      await rm(root, { recursive: true, force: true });
    });

    await run(root, "init");
    await run(root, "devtools", "genplugin", "Example", "Dev Author");
    await assert.rejects(run(root, "init", "Example"));
    await run(root, "devtools", "makeplugin", "Example", "-o", "Example.dison");
    const inspected = JSON.parse(
      (await run(root, "devtools", "inspect", "Example.dison")).stdout,
    );
    assert.equal(inspected.manifest.author, "Dev Author");
    assert.match(inspected.sha256, /^[a-f0-9]{64}$/);
    await run(root, "devtools", "extractplugin", "Example.dison", "Extracted");
    await assert.rejects(run(root, "devtools", "extractplugin", "Example.dison", "Extracted"));
    assert.match((await run(root, "validate", "Extracted")).stdout, /Example 1.0.0/);
    assert.match((await run(root, "validate", "Example")).stdout, /Example 1.0.0/);
    await rename(join(root, "Example"), join(root, "plugins", "Example"));

    child = spawn(process.execPath, [cli, "--root", root, "start", "--mock"], {
      stdio: "ignore",
    });

    exited = new Promise((resolve) => child.once("close", resolve));

    const status = await waitForStatus(root, child);
    assert.equal(status.state, "initialized");
    assert.equal(status.plugins.Example, "enabled");

    const endpoint = JSON.parse(await readFile(join(root, "runtime", "control.json"), "utf8"));
    const response = await fetch(`http://127.0.0.1:${endpoint.port}/stop`, { method: "POST" });
    assert.equal(response.status, 401);

    assert.equal(JSON.parse((await run(root, "plugin", "list")).stdout).Example, "enabled");
    const info = JSON.parse((await run(root, "plugin", "info", "Example")).stdout);
    assert.equal(info.version, "1.0.0");
    const permissions = JSON.parse(
      (await run(root, "devtools", "listperms", "Example")).stdout,
    );
    assert.deepEqual(permissions.declared, ["discord.message.reply"]);
    assert.deepEqual(permissions.granted, []);
    const check = JSON.parse(
      (await run(root, "devtools", "checkperm", "Example", "discord.message.reply")).stdout,
    );
    assert.equal(check.granted, false);
    const handlers = JSON.parse(
      (await run(root, "devtools", "handlersbyplugin", "Example")).stdout,
    );
    assert.deepEqual(handlers, [{ plugin: "Example", event: "messageCreate" }]);
    await run(root, "plugin", "disable", "Example");
    assert.equal(JSON.parse((await run(root, "plugin", "list")).stdout).Example, "disabled");
    const disabledHandlers = (await run(root, "devtools", "handlersbyplugin", "Example")).stdout;
    assert.deepEqual(JSON.parse(disabledHandlers), []);
    await run(root, "plugin", "enable", "Example");
    await run(root, "plugin", "reload", "Example");
    assert.match((await run(root, "logs", "10")).stdout, /Plugin reload: example/);

    const session = spawn(process.execPath, [cli, "--root", root, "console"], {
      stdio: ["pipe", "pipe", "pipe"],
    });
    let output = "";
    session.stdout.on("data", (bytes) => {
      output += bytes.toString();
    });
    session.stderr.on("data", (bytes) => {
      output += bytes.toString();
    });
    const consoleExit = new Promise((resolve) => session.once("close", resolve));
    session.stdin.end("plugin info Example\nexit\n");
    assert.equal(await Promise.race([consoleExit, delay(10000, -1, { ref: false })]), 0);
    assert.match(output, /Runtime console/);
    assert.match(output, /"name": "Example"/);
    assert.equal(JSON.parse((await run(root, "status")).stdout).state, "initialized");
    await run(root, "stop");
    assert.equal(await exited, 0);
    await assert.rejects(run(root, "status"));
  },
);
