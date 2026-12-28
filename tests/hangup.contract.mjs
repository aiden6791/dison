import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { access, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const cli = fileURLToPath(new URL("../packages/cli/dist/main.js", import.meta.url));

test(
  "SIGHUP releases the lock and an existing lock is explained",
  { skip: process.platform === "win32", timeout: 30000 },
  async (t) => {
    const root = await mkdtemp(join(tmpdir(), "dison-hangup-"));
    const lock = join(root, "runtime", "core.lock");
    const args = [cli, "--root", root, "start", "--mock"];
    await writeFile(join(root, ".env"), "");
    const child = spawn(process.execPath, args, { stdio: ["ignore", "pipe", "inherit"] });
    t.after(async () => {
      child.kill("SIGTERM");
      await rm(root, { recursive: true, force: true });
    });
    const closed = new Promise((resolve) => child.once("close", resolve));

    await new Promise((resolve, reject) => {
      child.once("close", () => reject(new Error("exited before startup")));
      child.stdout.on("data", (data) => {
        if (String(data).includes("runtime initialized")) resolve();
      });
    });

    const second = spawnSync(process.execPath, args, { encoding: "utf8" });
    assert.equal(second.status, 1);
    assert.match(second.stderr, /Core lock exists/);

    child.kill("SIGHUP");
    assert.equal(await closed, 0);
    await assert.rejects(access(lock), { code: "ENOENT" });
  },
);
