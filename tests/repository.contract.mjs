import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { DevTools } from "../packages/cli/dist/devtools/DevTools.js";
import { PluginRepository } from "../packages/cli/dist/repository/PluginRepository.js";

test("repository downloads a pinned archive and rejects tampering or overwrite", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "dison-repository-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const script = join(root, "Sample.ts");
  await writeFile(
    script,
    [
      "/**",
      " * @name Sample",
      " * @version 1.0.0",
      " * @api 1",
      " */",
      'import { PluginBase } from "@dison/sdk";',
      "export default class Main extends PluginBase {}",
    ].join("\n"),
  );
  const archive = join(root, "Sample.dison");
  await DevTools.make(script, archive);
  const bytes = await readFile(archive);
  const entry = {
    name: "Sample",
    version: "1.0.0",
    description: "Sample plugin",
    url: "https://example.com/Sample.dison",
    sha256: createHash("sha256").update(bytes).digest("hex"),
  };
  const catalog = { format: 1, plugins: [entry] };
  const repository = new PluginRepository(catalog, async (url, options) => {
    assert.equal(String(url), entry.url);
    assert.equal(options.redirect, "error");
    return new Response(bytes);
  });
  assert.equal(repository.search("sample").length, 1);
  assert.equal(repository.search("missing").length, 0);
  const output = join(root, "Download.dison");
  await repository.download("sample", "1.0.0", output);
  assert.deepEqual(await readFile(output), bytes);
  await assert.rejects(repository.download("Sample", "1.0.0", output), { code: "EEXIST" });
  await assert.rejects(repository.download("Sample", "2.0.0", output), /Unknown exact/);
  const tampered = new PluginRepository(catalog, async () => new Response("tampered"));
  await assert.rejects(tampered.download("Sample", "1.0.0", join(root, "Bad.dison")), /SHA-256/);
  assert.throws(
    () => new PluginRepository({ format: 1, plugins: [{ ...entry, url: "http://example.com" }] }),
  );
});
