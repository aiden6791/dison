import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { packPlugin, readArchive } from "../packages/cli/dist/plugin/archive.js";
import { decodeZip, encodeZip } from "../packages/cli/dist/plugin/zip.js";
import { Server, bootstrap } from "../packages/core/dist/index.js";
import { PluginLoader } from "../packages/core/dist/plugin/PluginLoader.js";

test("ZIP limits and portable paths", () => {
  for (const name of ["../escape", "/absolute", "C:/test", "a\\b", "CON.txt"]) {
    assert.throws(() => encodeZip(new Map([[name, Buffer.from("x")]])));
  }
  assert.throws(() =>
    encodeZip(
      new Map([
        ["A", Buffer.alloc(0)],
        ["a", Buffer.alloc(0)],
      ]),
    ),
  );
  assert.throws(() =>
    encodeZip(
      new Map([
        ["a", Buffer.alloc(0)],
        ["a/b", Buffer.alloc(0)],
      ]),
    ),
  );
  const good = encodeZip(new Map([["safe", Buffer.from("test")]]));
  assert.equal(decodeZip(good).get("safe").toString(), "test");
  const corrupt = Buffer.from(good);
  corrupt[34] ^= 1;
  assert.throws(() => decodeZip(corrupt));
});

test("archive packs, validates, loads and rejects modified payload/cache", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "dison-archive-"));
  const server = new Server(root);
  t.after(async () => {
    await server.stop();
    await rm(root, { recursive: true, force: true });
  });
  await bootstrap(root);
  const source = join(root, "source");
  await mkdir(join(source, "dist"), { recursive: true });
  await mkdir(join(source, "resources"));
  await writeFile(
    join(source, "plugin.yml"),
    "name: Packed\nversion: 1.0.0\napi: '1'\nmain: dist/Main.mjs\n",
  );
  await writeFile(
    join(source, "dist", "Main.mjs"),
    'import { PluginBase } from "@dison/sdk"; export default class Main extends PluginBase {}',
  );
  await writeFile(join(source, "resources", "text.txt"), "resource");
  const archive = join(root, "plugins", "Packed.dison");
  await packPlugin(source, archive);
  await assert.rejects(packPlugin(source, archive));
  const parsed = await readArchive(archive);
  assert.equal(parsed.manifest.name, "Packed");
  assert.equal(parsed.entries.get("resources/text.txt").toString(), "resource");

  const changed = decodeZip(await readFile(archive));
  changed.set("resources/text.txt", Buffer.from("changed"));
  const invalid = join(root, "invalid.dison");
  await writeFile(invalid, encodeZip(changed));
  await assert.rejects(readArchive(invalid), /index mismatch/);

  const loader = new PluginLoader(join(root, "plugins"));
  const [plugin] = await loader.discover(async (_, error) => {
    throw error;
  });
  await server.start();
  assert.equal(server.getPluginStates().get("Packed"), "enabled");
  await server.stop();
  await writeFile(plugin.entry, "bad cache");
  const errors = [];
  assert.deepEqual(
    await loader.discover(async (name) => {
      errors.push(name);
    }),
    [],
  );
  assert.deepEqual(errors, ["Packed.dison"]);
});
