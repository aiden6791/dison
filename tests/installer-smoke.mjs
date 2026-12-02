import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const runtime = join(root, ".runtime");
const cli = join(root, "packages", "cli", "dist", "main.js");
const windows = process.platform === "win32";

function execute(command, args, capture = false) {
  const result = spawnSync(command, args, {
    cwd: root,
    encoding: "utf8",
    stdio: capture ? "pipe" : "inherit",
    timeout: 240000,
  });
  assert.ifError(result.error);
  assert.equal(result.status, 0, result.stderr ?? "Command failed");
  return result.stdout?.trim();
}

function install() {
  if (windows) {
    execute("cmd.exe", ["/d", "/c", "installer.cmd"]);
  } else {
    execute("bash", ["installer.sh"]);
  }
}

function launch(command) {
  return windows
    ? execute("cmd.exe", ["/d", "/c", "dison.cmd " + command], true)
    : execute("bash", ["dison.sh", command], true);
}

assert.equal(existsSync(runtime), false, "Use a disposable checkout for installer smoke tests");
install();
assert.ok(existsSync(cli));
assert.ok(existsSync(join(runtime, "plugins")));
assert.ok(existsSync(join(runtime, "plugin-data")));
assert.match(launch("version"), /^\d+\.\d+\.\d+$/);
assert.match(launch("doctor"), /Node: v22/);

const config = join(runtime, "dison.yml");
const env = join(runtime, ".env");
const data = join(runtime, "plugin-data", "installer-test.json");
const original = readFileSync(config, "utf8") + "# preserved config\n";
writeFileSync(config, original);
writeFileSync(env, "DISCORD_TOKEN=\n# preserved environment\n");
writeFileSync(data, '{"preserved":true}\n');

install();
assert.equal(readFileSync(config, "utf8"), original);
assert.equal(readFileSync(env, "utf8"), "DISCORD_TOKEN=\n# preserved environment\n");
assert.equal(readFileSync(data, "utf8"), '{"preserved":true}\n');

const core = spawn(process.execPath, [cli, "--root", runtime, "start", "--mock"], {
  cwd: root,
  stdio: "inherit",
});
const exited = new Promise((resolve) => {
  core.once("error", () => resolve(-1));
  core.once("close", (code) => resolve(code));
});

try {
  const deadline = Date.now() + 30000;
  let ready = false;
  while (Date.now() < deadline && core.exitCode === null) {
    try {
      const status = JSON.parse(launch("status"));
      if (status.state === "initialized") {
        ready = true;
        break;
      }
    } catch {
      // The authenticated control endpoint is not available before startup.
    }
    await delay(250);
  }
  assert.equal(ready, true, "Mock Core did not initialize");
  launch("stop");
  assert.equal(await Promise.race([exited, delay(15000, -1, { ref: false })]), 0);
  assert.equal(existsSync(join(runtime, "runtime", "core.lock")), false);
  assert.equal(existsSync(join(runtime, "runtime", "control.json")), false);
} finally {
  if (core.exitCode === null) {
    try {
      launch("stop");
    } catch {
      core.kill();
    }
  }
}

console.log("Installer smoke test passed: installation, reinstallation, mock lifecycle.");
