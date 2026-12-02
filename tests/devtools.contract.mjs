import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { DevTools } from "../packages/cli/dist/devtools/DevTools.js";

test("DevTools packages a DocBlock script and extracts verified compiled bytes", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "dison-devtools-test-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const script = join(root, "Example.ts");
  const archive = join(root, "Example.dison");
  const destination = join(root, "Extracted");
  await writeFile(
    script,
    [
      "/**",
      " * @name Example",
      " * @version 1.0.0",
      " * @api 1",
      " */",
      'import { PluginBase } from "@dison/sdk";',
      "export default class Example extends PluginBase {}",
    ].join("\n"),
  );
  await DevTools.make(script, archive);
  const inspected = await DevTools.inspect(archive);
  assert.equal(inspected.manifest.main, "dist/Main.mjs");
  await DevTools.extract(archive, destination);
  assert.match(await readFile(join(destination, "dist/Main.mjs"), "utf8"), /PluginBase/);
  await assert.rejects(DevTools.make(script, archive), { code: "EEXIST" });
  await assert.rejects(DevTools.extract(archive, destination), { code: "EEXIST" });
  const broken = join(root, "Broken.dison");
  await writeFile(broken, "not an archive");
  await assert.rejects(DevTools.extract(broken, join(root, "Broken")));
});

test("DevTools reports effective grants and event subscriptions without mutating status", async () => {
  const status = {
    details: [
      {
        name: "Example",
        state: "enabled",
        permissions: ["discord.message.reply", "discord.channel.send"],
        grantedPermissions: ["discord.message.reply"],
        events: ["messageCreate", "guildCreate"],
      },
    ],
  };
  const dev = new DevTools(async () => status);
  assert.equal((await dev.checkPermission("example", "discord.message.reply")).granted, true);
  assert.equal((await dev.checkPermission("Example", "discord.channel.send")).granted, false);
  assert.deepEqual(await dev.handlers("message"), [{ plugin: "Example", event: "messageCreate" }]);
  assert.deepEqual((await dev.permissions("Example")).denied, ["discord.channel.send"]);
  await assert.rejects(dev.permissions("Unknown"), /Unknown plugin/);
});
