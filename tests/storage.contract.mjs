import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { PluginDataStore } from "../packages/core/dist/storage/PluginDataStore.js";
import { SqlDataStore } from "../packages/core/dist/storage/SqlDataStore.js";
import { Config, SqlStorage } from "../packages/sdk/dist/index.js";

for (const driver of ["sqlite", "postgresql"]) {
  test(
    "storage contract: " + driver,
    { skip: driver === "postgresql" && !process.env.DISON_POSTGRES_URL },
    async (t) => {
      const root = await mkdtemp(join(tmpdir(), "dison-storage-"));
      const name = "Store" + Date.now() + Math.floor(Math.random() * 10000);
      const legacy = new PluginDataStore(root);
      const store = new SqlDataStore(root, driver, legacy);
      t.after(async () => rm(root, { recursive: true, force: true }));
      const config = new Config((method, params) => legacy.execute(name, method, params));
      await config.setNested("ui.theme", "dark");
      assert.equal(await config.getNested("ui.theme"), "dark");
      assert.equal(await config.getNested("ui.missing", "default"), "default");
      assert.deepEqual(await config.getAll(), { ui: { theme: "dark" } });
      await assert.rejects(config.setNested("__proto__.polluted", true));
      await config.removeNested("ui.theme");
      assert.equal(await config.getNested("ui.theme"), null);
      await legacy.execute(name, "plugin.data.set", { namespace: "data", key: "count", value: 7 });
      const sdk = new SqlStorage((method, params) => store.execute(name, method, params));
      assert.equal(await sdk.importData(), 1);
      assert.equal(await sdk.get("count"), 7);
      assert.equal(await sdk.setDefault("count", 99), 7);
      await sdk.set("count", 8);
      assert.equal(await sdk.importData(), 0);
      assert.equal(await sdk.get("count"), 8);
      await sdk.set("nullable", null);
      assert.equal(await sdk.has("nullable"), true);
      await sdk.delete("nullable");
      assert.equal(await sdk.has("nullable"), false);
      assert.equal(
        await store.execute(name + "Other", "plugin.storage.get", { key: "count" }),
        null,
      );
      const reopened = new SqlDataStore(root, driver, legacy);
      assert.equal(await reopened.execute(name, "plugin.storage.get", { key: "count" }), 8);
      await sdk.delete("count");
    },
  );
}
