import postgres from "postgres";
import { ErrorCode, RpcError } from "@dison/protocol";
import type { Json, Params } from "@dison/protocol";

import type { PluginDataStore } from "./PluginDataStore.js";

import { SqliteExecutor } from "./SqliteExecutor.js";
import {
  assertVersion,
  checkStep,
  decode,
  encode,
  parseSnapshot,
  parseSteps,
  schema,
  snapshot,
  storageVersion,
  validKey,
} from "./StorageContract.js";
import type { Entry, Operation, Step, StorageDriver } from "./StorageContract.js";

export class SqlDataStore {
  private readonly queues = new Map<string, Promise<Json>>();
  private readonly sqlite: SqliteExecutor;
  private pool?: ReturnType<typeof postgres>;
  private initialization?: Promise<void>;
  private closeTask?: Promise<void>;
  private closed = false;
  private pending = 0;
  private lastOutcome: "idle" | "ok" | "error" = "idle";

  public constructor(
    root: string,
    private readonly driver: StorageDriver,
    private readonly legacy: PluginDataStore,
    private readonly url = process.env.DISON_POSTGRES_URL,
  ) {
    this.sqlite = new SqliteExecutor(root);
  }

  public async execute(name: string, method: string, params: Params): Promise<Json> {
    if (this.closed) {
      throw new RpcError(ErrorCode.Unavailable, "SQL storage closed");
    }
    const operation = method.slice("plugin.storage.".length) as Operation;
    const key = params.key;
    const writes = operation === "set" || operation === "default";
    const transaction = operation === "transaction";
    const migrate = operation === "migrate";
    const restore = operation === "restore";
    const noParams = ["import", "version", "snapshot"].includes(operation);
    if (
      !/^[A-Za-z][A-Za-z0-9_-]{0,63}$/.test(name) ||
      !method.startsWith("plugin.storage.") ||
      ![
        "get",
        "set",
        "delete",
        "default",
        "has",
        "import",
        "transaction",
        "version",
        "migrate",
        "snapshot",
        "restore",
      ].includes(operation) ||
      Object.keys(params).length !== (noParams ? 0 : migrate || writes ? 2 : 1) ||
      (!noParams && !transaction && !migrate && !restore && !validKey(key)) ||
      ((transaction || migrate) && !Object.hasOwn(params, "operations")) ||
      (restore && !Object.hasOwn(params, "snapshot")) ||
      (writes && !Object.hasOwn(params, "value"))
    ) {
      throw new RpcError(ErrorCode.InvalidParams, "Invalid SQL storage operation");
    }
    const steps = transaction || migrate ? parseSteps(params.operations) : [];
    const targetVersion = migrate ? storageVersion(params.version) : 0;
    if (migrate && targetVersion === 0) {
      throw new RpcError(ErrorCode.InvalidParams, "Migration version must be positive");
    }
    const backup = restore ? parseSnapshot(params.snapshot) : undefined;
    if (this.pending >= 128) {
      throw new RpcError(ErrorCode.Overloaded, "SQL storage queue full");
    }
    this.pending += 1;
    const plugin = name.toLowerCase();
    const task = (this.queues.get(plugin) ?? Promise.resolve(null))
      .catch(() => null)
      .then(async () => {
        if (this.closed) {
          throw new RpcError(ErrorCode.Unavailable, "SQL storage closed");
        }
        const entries: Entry[] = backup?.entries ?? [];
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
        const encoded = migrate
          ? String(targetVersion)
          : backup
            ? String(backup.version)
            : writes
              ? encode(params.value ?? null)
              : "";
        if (this.driver === "sqlite") {
          return this.sqlite.execute(
            plugin,
            operation,
            typeof key === "string" ? key : "",
            encoded,
            entries,
            steps,
          );
        }
        return this.postgresql(
          plugin,
          operation,
          typeof key === "string" ? key : "",
          encoded,
          entries,
          steps,
        );
      });
    this.queues.set(plugin, task);
    try {
      const result = await task;
      this.lastOutcome = "ok";
      return result;
    } catch (error) {
      this.lastOutcome = "error";
      if (error instanceof RpcError) {
        throw error;
      }
      throw new RpcError(ErrorCode.Unavailable, "SQL storage operation failed");
    } finally {
      this.pending -= 1;
      if (this.queues.get(plugin) === task) {
        this.queues.delete(plugin);
      }
    }
  }

  public getHealth() {
    return {
      driver: this.driver,
      pending: this.pending,
      lastOutcome: this.lastOutcome,
      closed: this.closed,
    };
  }

  public close(): Promise<void> {
    if (!this.closeTask) {
      this.closed = true;
      this.closeTask = (async () => {
        try {
          await Promise.all([this.sqlite.close(), this.pool?.end({ timeout: 2 })]);
        } finally {
          await Promise.allSettled(this.queues.values());
        }
      })();
    }
    return this.closeTask;
  }

  private getPool(): ReturnType<typeof postgres> {
    if (this.closed || !this.url || !/^postgres(?:ql)?:\/\//.test(this.url)) {
      throw new RpcError(ErrorCode.Unavailable, "PostgreSQL storage is not configured or closed");
    }
    this.pool ??= postgres(this.url, {
      max: 4,
      idle_timeout: 20,
      connect_timeout: 5,
      connection: { statement_timeout: 5000, lock_timeout: 2000 },
      onnotice: () => {},
    });
    return this.pool;
  }

  private async initialize(sql: ReturnType<typeof postgres>): Promise<void> {
    if (!this.initialization) {
      this.initialization = (async () => {
        for (let attempt = 0; attempt < 2; attempt += 1) {
          if (this.closed) {
            throw new RpcError(ErrorCode.Unavailable, "SQL storage closed");
          }
          try {
            await sql.begin(async (tx) => {
              await tx.unsafe("SELECT pg_advisory_xact_lock(43810512)");
              await tx.unsafe(schema);
            });
            return;
          } catch (error) {
            if (attempt === 1 || this.closed) {
              throw error;
            }
          }
        }
      })().catch((error: unknown) => {
        this.initialization = undefined;
        throw error;
      });
    }
    await this.initialization;
  }

  private async postgresql(
    plugin: string,
    operation: Operation,
    key: string,
    encoded: string,
    entries: Entry[],
    steps: Step[],
  ): Promise<Json> {
    const sql = this.getPool();
    await this.initialize(sql);
    if (this.closed) {
      throw new RpcError(ErrorCode.Unavailable, "SQL storage closed");
    }
    const select = "SELECT value FROM dison_storage_v1 WHERE plugin = $1 AND key = $2";
    const insert =
      "INSERT INTO dison_storage_v1(plugin,key,value) VALUES ($1,$2,$3) ON CONFLICT(plugin,key) DO NOTHING";
    const upsert =
      "INSERT INTO dison_storage_v1(plugin,key,value) VALUES ($1,$2,$3) ON CONFLICT(plugin,key) DO UPDATE SET value=excluded.value";
    const remove = "DELETE FROM dison_storage_v1 WHERE plugin = $1 AND key = $2";
    return (await sql.begin(async (tx) => {
      // All cooperating instances serialize writes and checks for the same plugin.
      await tx.unsafe("SELECT pg_advisory_xact_lock(43810512, hashtext($1::text))", [plugin]);
      if (operation === "get" || operation === "has") {
        const rows = await tx.unsafe<{ value: string }[]>(select, [plugin, key]);
        return operation === "has" ? rows.length !== 0 : rows[0] ? decode(rows[0].value) : null;
      }
      if (operation === "delete") {
        await tx.unsafe(remove, [plugin, key]);
        return null;
      }
      if (operation === "set") {
        await tx.unsafe(upsert, [plugin, key, encoded]);
        return null;
      }
      if (operation === "default") {
        await tx.unsafe(insert, [plugin, key, encoded]);
        const rows = await tx.unsafe<{ value: string }[]>(select, [plugin, key]);
        return decode(rows[0]?.value);
      }
      const meta = plugin + ":migration";
      const currentVersion = async (): Promise<number> => {
        const rows = await tx.unsafe<{ value: string }[]>(select, [meta, "version"]);
        return rows[0] ? storageVersion(decode(rows[0].value)) : 0;
      };
      if (operation === "version") {
        return currentVersion();
      }
      if (operation === "snapshot" || operation === "restore") {
        const rows = await tx.unsafe<{ key: string; value: string }[]>(
          "SELECT key,value FROM dison_storage_v1 WHERE plugin=$1 ORDER BY key LIMIT 1025",
          [plugin],
        );
        const version = await currentVersion();
        if (operation === "snapshot") {
          return snapshot(version, rows);
        }
        if (version !== 0 || rows.length !== 0) {
          throw new RpcError(ErrorCode.Conflict, "Restore requires empty storage");
        }
        const values = entries.map(([key, value]) => ({ key, value }));
        await tx.unsafe(
          "INSERT INTO dison_storage_v1(plugin,key,value) SELECT $1, t.key, t.value FROM jsonb_to_recordset($2::text::jsonb) AS t(key text,value text) ON CONFLICT(plugin,key) DO NOTHING",
          [plugin, JSON.stringify(values)],
        );
        await tx.unsafe(upsert, [meta, "version", encoded]);
        return null;
      }
      if (operation === "transaction" || operation === "migrate") {
        if (operation === "migrate") {
          const current = await currentVersion();
          if (current === Number(encoded)) {
            return false;
          }
          assertVersion(current, Number(encoded) - 1);
        }
        for (const step of steps) {
          if (step.op === "set") {
            await tx.unsafe(upsert, [plugin, step.key, encode(step.value)]);
          } else if (step.op === "delete") {
            await tx.unsafe(remove, [plugin, step.key]);
          } else {
            const rows = await tx.unsafe<{ value: string }[]>(select, [plugin, step.key]);
            checkStep(step, rows.length > 0, rows[0] ? decode(rows[0].value) : null);
          }
        }
        if (operation === "migrate") {
          await tx.unsafe(upsert, [meta, "version", encoded]);
          return true;
        }
        return null;
      }
      const rows = entries.map(([key, value]) => ({ key, value }));
      const result = await tx.unsafe(
        "INSERT INTO dison_storage_v1(plugin,key,value) SELECT $1, t.key, t.value FROM jsonb_to_recordset($2::text::jsonb) AS t(key text,value text) ON CONFLICT(plugin,key) DO NOTHING",
        [plugin, JSON.stringify(rows)],
      );
      return result.count;
    })) as Json;
  }
}
