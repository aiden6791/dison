import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { PluginDataStore } from "../packages/core/dist/storage/PluginDataStore.js";
import { SqlDataStore } from "../packages/core/dist/storage/SqlDataStore.js";
import { Server, bootstrap } from "../packages/core/dist/index.js";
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
      await config.setDefaults({ ui: { theme: "light", size: 12 }, nullable: null });
      assert.deepEqual(await config.getAll(), { ui: { theme: "dark", size: 12 }, nullable: null });
      assert.equal(await config.get("nullable", "fallback"), null);
      assert.equal(await config.get("missing", "fallback"), "fallback");
      assert.equal(await config.exists("ui"), true);
      assert.deepEqual((await config.getKeys()).sort(), ["nullable", "ui"]);
      await config.remove("nullable");
      await assert.rejects(config.setNested("__proto__.polluted", true));
      await config.removeNested("ui.theme");
      assert.equal(await config.getNested("ui.theme"), null);
      await config.setAll({ preserved: true });
      assert.deepEqual(await config.getAll(), { preserved: true });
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

for (const driver of ["sqlite", "postgresql"]) {
  test(
    "SQL storage through real worker IPC: " + driver,
    { skip: driver === "postgresql" && !process.env.DISON_POSTGRES_URL },
    async (t) => {
      const root = await mkdtemp(join(tmpdir(), "dison-storage-ipc-"));
      const name = "Worker" + Date.now() + Math.floor(Math.random() * 10000);
      const server = new Server(root);
      t.after(async () => {
        await server.stop();
        await rm(root, { recursive: true, force: true });
      });
      await bootstrap(root);
      const config = join(root, "dison.yml");
      await writeFile(
        config,
        (await readFile(config, "utf8")).replace("storage: sqlite", "storage: " + driver),
      );
      await writeFile(
        join(root, "plugins", name + ".ts"),
        [
          "/**",
          " * @name " + name,
          " * @version 1.0.0",
          " * @api 1",
          " */",
          'import { PluginBase } from "@dison/sdk";',
          "export default class Main extends PluginBase {",
          'async onEnable() { const config = this.getConfig(); await config.setDefaults({ ui: { theme: "dark" } }); if (await config.getNested("ui.theme") !== "dark") throw new Error("config"); const store = this.getStorage(); await this.getData().set("legacy", 7); await store.importData(); const value = await store.setDefault("count", 0); await store.set("count", value + 1); }',
          "}",
        ].join("\n"),
      );
      await server.start();
      assert.equal(server.getPluginStates().get(name), "enabled");
      await server.reloadPlugins();
      assert.equal(server.getPluginStates().get(name), "enabled");
      await server.stop();
      const legacy = new PluginDataStore(join(root, "plugin-data"));
      const store = new SqlDataStore(join(root, "plugin-data"), driver, legacy);
      assert.equal(await store.execute(name, "plugin.storage.get", { key: "count" }), 2);
      assert.equal(await store.execute(name, "plugin.storage.get", { key: "legacy" }), 7);
      await store.execute(name, "plugin.storage.delete", { key: "count" });
      await store.execute(name, "plugin.storage.delete", { key: "legacy" });
    },
  );
}
