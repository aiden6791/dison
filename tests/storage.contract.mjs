import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { createRequire } from "node:module";

import { PluginDataStore } from "../packages/core/dist/storage/PluginDataStore.js";
import { SqlDataStore } from "../packages/core/dist/storage/SqlDataStore.js";
import { SqliteExecutor } from "../packages/core/dist/storage/SqliteExecutor.js";
import { Server, bootstrap } from "../packages/core/dist/index.js";
import { Config, ErrorCode, SqlStorage } from "../packages/sdk/dist/index.js";

for (const driver of ["sqlite", "postgresql"]) {
  test(
    "storage contract: " + driver,
    { skip: driver === "postgresql" && !process.env.DISON_POSTGRES_URL },
    async (t) => {
      const root = await mkdtemp(join(tmpdir(), "dison-storage-"));
      const name = "Store" + Date.now() + Math.floor(Math.random() * 10000);
      const legacy = new PluginDataStore(root);
      const store = new SqlDataStore(root, driver, legacy);
      t.after(async () => {
        await store.close();
        await rm(root, { recursive: true, force: true });
      });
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
      await config.useYaml();
      assert.deepEqual(await config.reload(), { preserved: true });
      const yamlPath = join(root, name.toLowerCase(), "config.yml");
      for (const invalid of [
        "preserved: true\npreserved: false\n",
        "a: &anchor true\nb: *anchor\n",
        "number: .inf\n",
      ]) {
        await writeFile(yamlPath, invalid);
        await assert.rejects(config.reload());
      }
      await writeFile(yamlPath, "preserved: false\n");
      const schema = {
        parse(value) {
          if (typeof value.preserved !== "boolean") {
            throw new Error("Invalid schema");
          }
          return value;
        },
      };
      assert.deepEqual(await config.validate(schema), { preserved: false });
      await assert.rejects(config.setValidated(schema, { preserved: "bad" }));
      assert.deepEqual(await config.reload(), { preserved: false });
      await config.setValidated(schema, { preserved: true });
      assert.deepEqual(await config.reload(), { preserved: true });
      assert.deepEqual(
        JSON.parse(await readFile(join(root, name.toLowerCase(), "config.json"), "utf8")),
        { preserved: true },
      );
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
      try {
        assert.equal(await reopened.execute(name, "plugin.storage.get", { key: "count" }), 8);
      } finally {
        await reopened.close();
      }
      await sdk.transaction([
        { op: "expect", key: "count", value: 8 },
        { op: "set", key: "count", value: 9 },
        { op: "expectMissing", key: "new" },
        { op: "set", key: "new", value: null },
      ]);
      assert.equal(await sdk.get("count"), 9);
      assert.equal(await sdk.has("new"), true);
      await assert.rejects(
        sdk.transaction([
          { op: "set", key: "count", value: 10 },
          { op: "delete", key: "new" },
          { op: "expect", key: "count", value: 9 },
        ]),
        { code: ErrorCode.Conflict },
      );
      assert.equal(await sdk.get("count"), 9);
      assert.equal(await sdk.has("new"), true);
      await assert.rejects(sdk.transaction([]), { code: ErrorCode.InvalidParams });
      const competing = new SqlDataStore(root, driver, legacy);
      try {
        const other = new SqlStorage((method, params) => competing.execute(name, method, params));
        const results = await Promise.allSettled(
          [sdk, other].map((client) =>
            client.transaction([
              { op: "expect", key: "count", value: 9 },
              { op: "set", key: "count", value: 11 },
            ]),
          ),
        );
        assert.equal(results.filter((result) => result.status === "fulfilled").length, 1);
        assert.equal(results.filter((result) => result.status === "rejected").length, 1);
        assert.equal(await sdk.get("count"), 11);
      } finally {
        await competing.close();
      }
      assert.equal(await sdk.getVersion(), 0);
      assert.equal(await sdk.migrate(1, [{ op: "set", key: "migrated", value: true }]), true);
      assert.equal(await sdk.migrate(1, [{ op: "delete", key: "migrated" }]), false);
      await assert.rejects(
        sdk.migrate(2, [
          { op: "delete", key: "migrated" },
          { op: "expect", key: "count", value: 0 },
        ]),
        { code: ErrorCode.Conflict },
      );
      assert.equal(await sdk.getVersion(), 1);
      assert.equal(await sdk.get("migrated"), true);
      const backup = await sdk.exportSnapshot();
      const target = new SqlStorage((method, params) =>
        store.execute(name + "Restore", method, params),
      );
      await target.restoreSnapshot(backup);
      assert.deepEqual(await target.exportSnapshot(), backup);
      await assert.rejects(target.restoreSnapshot(backup), { code: ErrorCode.Conflict });
      for (const key of Object.keys(backup.values)) {
        await target.delete(key);
      }
      await sdk.delete("migrated");
      await sdk.delete("new");
      await sdk.delete("count");
      assert.equal(store.getHealth().pending, 0);
      assert.equal(store.getHealth().lastOutcome, "ok");
      await store.close();
      await assert.rejects(sdk.get("count"), { code: ErrorCode.Unavailable });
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
          'async onEnable() { const config = this.getConfig(); await config.setDefaults({ ui: { theme: "dark" } }); if (await config.getNested("ui.theme") !== "dark") throw new Error("config"); const store = this.getStorage(); await this.getData().set("legacy", 7); await store.importData(); const value = await store.setDefault("count", 0); await store.transaction([{ op: "expect", key: "count", value }, { op: "set", key: "count", value: value + 1 }]); }',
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
      try {
        assert.equal(await store.execute(name, "plugin.storage.get", { key: "count" }), 2);
        assert.equal(await store.execute(name, "plugin.storage.get", { key: "legacy" }), 7);
        await store.execute(name, "plugin.storage.delete", { key: "count" });
        await store.execute(name, "plugin.storage.delete", { key: "legacy" });
      } finally {
        await store.close();
      }
    },
  );
}

test(
  "logical snapshot round-trips across SQLite and PostgreSQL",
  { skip: !process.env.DISON_POSTGRES_URL },
  async (t) => {
    const root = await mkdtemp(join(tmpdir(), "dison-storage-portable-"));
    const name = "Portable" + Date.now() + Math.floor(Math.random() * 10000);
    const legacy = new PluginDataStore(root);
    const sqlite = new SqlDataStore(root, "sqlite", legacy);
    const postgres = new SqlDataStore(root, "postgresql", legacy);
    t.after(async () => {
      await Promise.all([sqlite.close(), postgres.close()]);
      await rm(root, { recursive: true, force: true });
    });
    const from = new SqlStorage((method, params) => sqlite.execute(name, method, params));
    const to = new SqlStorage((method, params) => postgres.execute(name, method, params));
    const destName = name + "Restored";
    const restored = new SqlStorage((method, params) => sqlite.execute(destName, method, params));
    const profile = { roles: ["user"], active: null };
    await from.migrate(1, [{ op: "set", key: "profile", value: profile }]);
    await to.restoreSnapshot(await from.exportSnapshot());
    assert.equal(await to.getVersion(), 1);
    await to.migrate(2, [{ op: "set", key: "counter", value: 5 }]);
    const backup = await to.exportSnapshot();
    await restored.restoreSnapshot(backup);
    assert.deepEqual(await restored.exportSnapshot(), backup);
    await to.delete("profile");
    await to.delete("counter");
  },
);

test("SQLite lock failure preserves committed data and permits recovery", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "dison-locked-sqlite-"));
  const store = new SqlDataStore(root, "sqlite", new PluginDataStore(root));
  t.after(async () => {
    await store.close();
    await rm(root, { recursive: true, force: true });
  });
  const sdk = new SqlStorage((method, params) => store.execute("Locked", method, params));
  await sdk.set("value", 1);
  const { DatabaseSync } = await import("node:sqlite");
  const external = new DatabaseSync(join(root, "locked", "storage.sqlite"));
  try {
    external.exec("BEGIN IMMEDIATE");
    try {
      await assert.rejects(sdk.set("value", 2), { code: ErrorCode.Unavailable });
      assert.equal(store.getHealth().pending, 0);
      assert.equal(store.getHealth().lastOutcome, "error");
    } finally {
      external.exec("ROLLBACK");
    }
  } finally {
    external.close();
  }
  assert.equal(await sdk.get("value"), 1);
  await sdk.set("value", 3);
  assert.equal(await sdk.get("value"), 3);
  assert.equal(store.getHealth().lastOutcome, "ok");
});

test("SQLite executor shares shutdown completion and rejects new operations", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "dison-sqlite-close-"));
  const executor = new SqliteExecutor(root);
  t.after(async () => {
    await executor.close();
    await rm(root, { recursive: true, force: true });
  });
  await executor.execute("close", "set", "key", "1", [], []);
  const pending = executor.execute("close", "set", "key", "2", [], []);
  const rejected = assert.rejects(pending, { code: ErrorCode.Unavailable });
  const first = executor.close();
  assert.equal(executor.close(), first);
  await Promise.all([first, rejected]);
  await assert.rejects(executor.execute("close", "get", "key", "", [], []), {
    code: ErrorCode.Unavailable,
  });
});

test(
  "PostgreSQL advisory lock timeout preserves data and permits recovery",
  { skip: !process.env.DISON_POSTGRES_URL },
  async (t) => {
    const root = await mkdtemp(join(tmpdir(), "dison-locked-postgres-"));
    const require = createRequire(new URL("../packages/core/package.json", import.meta.url));
    const postgres = require("postgres");
    const blocker = postgres(process.env.DISON_POSTGRES_URL, { max: 1 });
    const store = new SqlDataStore(root, "postgresql", new PluginDataStore(root));
    t.after(async () => {
      await Promise.all([blocker.end({ timeout: 2 }), store.close()]);
      await rm(root, { recursive: true, force: true });
    });
    const name = "Locked" + Date.now() + Math.floor(Math.random() * 10000);
    const sdk = new SqlStorage((method, params) => store.execute(name, method, params));
    await sdk.set("value", 1);
    await blocker.begin(async (tx) => {
      await tx.unsafe("SELECT pg_advisory_xact_lock(43810512, hashtext($1::text))", [
        name.toLowerCase(),
      ]);
      await assert.rejects(sdk.set("value", 2), { code: ErrorCode.Unavailable });
      assert.equal(store.getHealth().pending, 0);
      assert.equal(store.getHealth().lastOutcome, "error");
    });
    assert.equal(await sdk.get("value"), 1);
    await sdk.set("value", 3);
    assert.equal(await sdk.get("value"), 3);
    await sdk.delete("value");
  },
);

test("SQLite recovers the last committed value after an interrupted transaction", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "dison-sqlite-crash-"));
  const store = new SqlDataStore(root, "sqlite", new PluginDataStore(root));
  t.after(async () => {
    await store.close();
    await rm(root, { recursive: true, force: true });
  });
  const executor = new URL("../packages/core/dist/storage/SqliteExecutor.js", import.meta.url);
  const database = join(root, "crash", "storage.sqlite");
  const writer = spawnSync(
    process.execPath,
    [
      "--input-type=module",
      "-e",
      `
    import { SqliteExecutor } from ${JSON.stringify(executor.href)};
    import { DatabaseSync } from "node:sqlite";
    const executor = new SqliteExecutor(${JSON.stringify(root)});
    await executor.execute("crash", "set", "counter", "41", [], []);
    const database = new DatabaseSync(${JSON.stringify(database)});
    database.exec("BEGIN IMMEDIATE");
    const update = database.prepare("UPDATE dison_storage_v1 SET value = '42' WHERE key = 'counter'");
    if (update.run().changes !== 1) {
      throw new Error("Expected one uncommitted update");
    }
    process.kill(process.pid, "SIGKILL");
  `,
    ],
    { encoding: "utf8", timeout: 10000 },
  );
  assert.equal(writer.signal, "SIGKILL", writer.stderr);
  assert.equal(await store.execute("Crash", "plugin.storage.get", { key: "counter" }), 41);
});
