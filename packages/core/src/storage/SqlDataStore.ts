import { lstat, mkdir } from "node:fs/promises";
import { join } from "node:path";

import postgres from "postgres";
import { ErrorCode, RpcError } from "@dison/protocol";
import type { Json, Params } from "@dison/protocol";

import type { PluginDataStore } from "./PluginDataStore.js";

type StorageDriver = "sqlite" | "postgresql";
type Operation = "get" | "set" | "delete" | "default" | "has" | "import";
type Entry = [string, string];
const MAX_VALUE = 65536;
const schema =
  "CREATE TABLE IF NOT EXISTS dison_storage_v1 (plugin TEXT NOT NULL, key TEXT NOT NULL, value TEXT NOT NULL, PRIMARY KEY(plugin, key))";

function validKey(key: unknown): key is string {
  return typeof key === "string" && /^[A-Za-z0-9_.-]{1,128}$/.test(key);
}

function encode(value: Json): string {
  const encoded = JSON.stringify(value);
  if (Buffer.byteLength(encoded) > MAX_VALUE) {
    throw new RpcError(ErrorCode.Overloaded, "SQL storage value size limit");
  }
  return encoded;
}

function decode(value: unknown): Json {
  if (typeof value !== "string" || Buffer.byteLength(value) > MAX_VALUE) {
    throw new Error("Invalid stored value");
  }
  return JSON.parse(value) as Json;
}

export class SqlDataStore {
  private readonly queues = new Map<string, Promise<Json>>();

  public constructor(
    private readonly root: string,
    private readonly driver: StorageDriver,
    private readonly legacy: PluginDataStore,
    private readonly url = process.env.DISON_POSTGRES_URL,
  ) {}

  public async execute(name: string, method: string, params: Params): Promise<Json> {
    const operation = method.slice("plugin.storage.".length) as Operation;
    const key = params.key;
    const writes = operation === "set" || operation === "default";
    if (
      !/^[A-Za-z][A-Za-z0-9_-]{0,63}$/.test(name) ||
      !["get", "set", "delete", "default", "has", "import"].includes(operation) ||
      Object.keys(params).length !== (operation === "import" ? 0 : writes ? 2 : 1) ||
      (operation !== "import" && !validKey(key)) ||
      (writes && !Object.hasOwn(params, "value"))
    ) {
      throw new RpcError(ErrorCode.InvalidParams, "Invalid SQL storage operation");
    }
    const plugin = name.toLowerCase();
    const task = (this.queues.get(plugin) ?? Promise.resolve(null))
      .catch(() => null)
      .then(async () => {
        const entries: Entry[] = [];
        if (operation === "import") {
          const value = await this.legacy.execute(name, "plugin.data.all", { namespace: "data" });
          if (
            !value ||
            typeof value !== "object" ||
            Array.isArray(value) ||
            Object.keys(value).length > 1024
          ) {
            throw new Error("Invalid legacy storage");
          }
          for (const [entryKey, entryValue] of Object.entries(value)) {
            if (!validKey(entryKey)) {
              throw new Error("Invalid legacy key");
            }
            entries.push([entryKey, encode(entryValue)]);
          }
        }
        const encoded = writes ? encode(params.value ?? null) : "";
        if (this.driver === "sqlite") {
          return this.sqlite(
            plugin,
            operation,
            typeof key === "string" ? key : "",
            encoded,
            entries,
          );
        }
        return this.postgresql(
          plugin,
          operation,
          typeof key === "string" ? key : "",
          encoded,
          entries,
        );
      });
    this.queues.set(plugin, task);
    try {
      return await task;
    } finally {
      if (this.queues.get(plugin) === task) {
        this.queues.delete(plugin);
      }
    }
  }

  private async sqlite(
    plugin: string,
    operation: Operation,
    key: string,
    encoded: string,
    entries: Entry[],
  ): Promise<Json> {
    const directory = join(this.root, plugin);
    await mkdir(directory, { recursive: true, mode: 0o700 });
    if (!(await lstat(directory)).isDirectory()) {
      throw new Error("Invalid storage directory");
    }
    const path = join(directory, "storage.sqlite");
    try {
      if (!(await lstat(path)).isFile()) {
        throw new Error("Invalid database path");
      }
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
        throw error;
      }
    }
    const { DatabaseSync } = await import("node:sqlite");
    const db = new DatabaseSync(path);
    try {
      db.exec("PRAGMA busy_timeout = 1000");
      db.exec(schema);
      const get = db.prepare("SELECT value FROM dison_storage_v1 WHERE plugin = ? AND key = ?");
      const insert = db.prepare(
        "INSERT INTO dison_storage_v1(plugin,key,value) VALUES (?,?,?) ON CONFLICT(plugin,key) DO NOTHING",
      );
      if (operation === "get" || operation === "has") {
        const row = get.get(plugin, key);
        return operation === "has" ? row !== undefined : row ? decode(row.value) : null;
      }
      if (operation === "delete") {
        db.prepare("DELETE FROM dison_storage_v1 WHERE plugin = ? AND key = ?").run(plugin, key);
        return null;
      }
      if (operation === "set") {
        db.prepare(
          "INSERT INTO dison_storage_v1(plugin,key,value) VALUES (?,?,?) ON CONFLICT(plugin,key) DO UPDATE SET value=excluded.value",
        ).run(plugin, key, encoded);
        return null;
      }
      db.exec("BEGIN IMMEDIATE");
      try {
        let result: Json;
        if (operation === "default") {
          insert.run(plugin, key, encoded);
          result = decode(get.get(plugin, key)?.value);
        } else {
          let count = 0;
          for (const [entryKey, entryValue] of entries) {
            count += Number(insert.run(plugin, entryKey, entryValue).changes);
          }
          result = count;
        }
        db.exec("COMMIT");
        return result;
      } catch (error) {
        db.exec("ROLLBACK");
        throw error;
      }
    } finally {
      db.close();
    }
  }

  private async postgresql(
    plugin: string,
    operation: Operation,
    key: string,
    encoded: string,
    entries: Entry[],
  ): Promise<Json> {
    if (!this.url || !/^postgres(?:ql)?:\/\//.test(this.url)) {
      throw new RpcError(ErrorCode.Unavailable, "PostgreSQL storage is not configured");
    }
    const sql = postgres(this.url, {
      max: 1,
      connect_timeout: 5,
      connection: { statement_timeout: 5000, lock_timeout: 2000 },
      onnotice: () => {},
    });
    const select = "SELECT value FROM dison_storage_v1 WHERE plugin = $1 AND key = $2";
    const insert =
      "INSERT INTO dison_storage_v1(plugin,key,value) VALUES ($1,$2,$3) ON CONFLICT(plugin,key) DO NOTHING";
    try {
      await sql.begin(async (tx) => {
        await tx.unsafe("SELECT pg_advisory_xact_lock(43810512)");
        await tx.unsafe(schema);
      });
      if (operation === "get" || operation === "has") {
        const rows = await sql.unsafe<{ value: string }[]>(select, [plugin, key]);
        return operation === "has" ? rows.length !== 0 : rows[0] ? decode(rows[0].value) : null;
      }
      if (operation === "delete") {
        await sql.unsafe("DELETE FROM dison_storage_v1 WHERE plugin = $1 AND key = $2", [
          plugin,
          key,
        ]);
        return null;
      }
      if (operation === "set") {
        await sql.unsafe(
          "INSERT INTO dison_storage_v1(plugin,key,value) VALUES ($1,$2,$3) ON CONFLICT(plugin,key) DO UPDATE SET value=excluded.value",
          [plugin, key, encoded],
        );
        return null;
      }
      return (await sql.begin(async (tx) => {
        if (operation === "default") {
          await tx.unsafe(insert, [plugin, key, encoded]);
          const rows = await tx.unsafe<{ value: string }[]>(select, [plugin, key]);
          return decode(rows[0]?.value);
        }
        const rows = entries.map(([key, value]) => ({ key, value }));
        const result = await tx.unsafe(
          "INSERT INTO dison_storage_v1(plugin,key,value) SELECT $1, t.key, t.value FROM jsonb_to_recordset($2::text::jsonb) AS t(key text,value text) ON CONFLICT(plugin,key) DO NOTHING",
          [plugin, JSON.stringify(rows)],
        );
        return result.count;
      })) as Json;
    } finally {
      await sql.end({ timeout: 1 });
    }
  }
}
