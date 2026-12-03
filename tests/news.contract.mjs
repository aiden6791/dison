import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

import { compileScript } from "../packages/cli/dist/plugin/script.js";
import { PluginBase } from "../packages/sdk/dist/index.js";

test("News reads a bounded source and records delivery only after successful send", async (t) => {
  const root = await mkdtemp(
    join(fileURLToPath(new URL("../packages/core/", import.meta.url)), ".news-test-"),
  );
  t.after(() => rm(root, { recursive: true, force: true }));
  const compiled = await compileScript(
    fileURLToPath(new URL("../official-plugins/News.ts", import.meta.url)),
  );
  const entry = join(root, "News.mjs");
  await writeFile(entry, compiled.output);
  const { NewsSource, PollNews } = await import(pathToFileURL(entry).href);
  const source = new NewsSource(async (url) => {
    if (String(url).endsWith("newstories.json")) return Response.json([123]);
    assert.match(String(url), /item\/123\.json$/);
    return Response.json({ id: 123, title: "Fixture title" });
  });
  assert.deepEqual(await source.latest(), {
    id: 123,
    title: "Fixture title",
    url: "https://news.ycombinator.com/item?id=123",
  });
  const storage = new Map();
  const deliveries = [];
  const config = { enabled: true, guildId: "11111111111111111", channelId: "22222222222222222" };
  let fail = true;
  const plugin = new (class extends PluginBase {})();
  plugin.bindRuntime(async (method, params) => {
    if (method === "plugin.data.get") return config[params.key] ?? null;
    if (method === "plugin.storage.get") return storage.get(params.key) ?? null;
    if (method === "plugin.storage.set") {
      storage.set(params.key, params.value);
      return null;
    }
    if (method === "plugin.log") return null;
    if (method === "plugin.background.send") {
      if (fail) throw new Error("fixture delivery failed");
      deliveries.push(params.content);
      return "33333333333333333";
    }
    throw new Error("Unexpected method " + method);
  });
  const poll = new PollNews(plugin, source);
  await poll.run();
  assert.equal(storage.has("lastStory"), false);
  fail = false;
  await poll.run();
  assert.equal(storage.get("lastStory"), 123);
  await poll.run();
  assert.equal(deliveries.length, 1);
});
