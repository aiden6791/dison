import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { Server, bootstrap } from "../packages/core/dist/index.js";

async function fixture(t) {
  const root = await mkdtemp(join(tmpdir(), "dison-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  return root;
}

test("bootstrap preserves files", async (t) => {
  const root = await fixture(t);
  await bootstrap(root);
  await writeFile(join(root, ".env"), "custom");
  await bootstrap(root);

  assert.equal(await readFile(join(root, ".env"), "utf8"), "custom");
});

test("server lifecycle and duplicate lock", async (t) => {
  const root = await fixture(t);
  const first = new Server(root);
  const second = new Server(root);

  await first.start();

  try {
    assert.equal(first.getState(), "initialized");
    await assert.rejects(second.start(), /lock exists/);
  } finally {
    await first.stop();
  }

  assert.equal(first.getState(), "stopped");

  const restarted = new Server(root);
  await restarted.start();
  await restarted.stop();
});

test("invalid config releases lock", async (t) => {
  const root = await fixture(t);
  await bootstrap(root);

  const path = join(root, "dison.yml");
  const valid = await readFile(path, "utf8");

  await writeFile(path, "version: 2");
  await assert.rejects(new Server(root).start(), /Invalid/);

  await writeFile(path, valid);

  const server = new Server(root);
  await server.start();
  await server.stop();
});
