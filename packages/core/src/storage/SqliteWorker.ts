import { lstat, mkdir } from "node:fs/promises";
import { join } from "node:path";
import { parentPort, workerData } from "node:worker_threads";

import { ErrorCode, RpcError } from "@dison/protocol";
import type { Json } from "@dison/protocol";

import {
  assertVersion,
  checkStep,
  decode,
  encode,
  schema,
  snapshot,
  storageVersion,
} from "./StorageContract.js";
import type { Entry, Operation, Step } from "./StorageContract.js";

async function executeSqlite(
  root: string,
  plugin: string,
  operation: Operation,
  key: string,
  encoded: string,
  entries: Entry[],
  steps: Step[],
): Promise<Json> {
  const directory = join(root, plugin);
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
      const meta = plugin + ":migration";
      const currentVersion = (): number => {
        const row = get.get(meta, "version");
        return row ? storageVersion(decode(row.value)) : 0;
      };
      if (operation === "version") {
        result = currentVersion();
      } else if (operation === "snapshot" || operation === "restore") {
        const rows = db
          .prepare("SELECT key,value FROM dison_storage_v1 WHERE plugin=? ORDER BY key LIMIT 1025")
          .all(plugin)
          .map((row) => ({ key: String(row.key), value: row.value }));
        const version = currentVersion();
        if (operation === "snapshot") {
          result = snapshot(version, rows);
        } else {
          if (version !== 0 || rows.length !== 0) {
            throw new RpcError(ErrorCode.Conflict, "Restore requires empty storage");
          }
          for (const [entryKey, entryValue] of entries) {
            insert.run(plugin, entryKey, entryValue);
          }
          db.prepare(
            "INSERT INTO dison_storage_v1(plugin,key,value) VALUES (?,?,?) ON CONFLICT(plugin,key) DO UPDATE SET value=excluded.value",
          ).run(meta, "version", encoded);
          result = null;
        }
      } else if (operation === "transaction" || operation === "migrate") {
        const upsert = db.prepare(
          "INSERT INTO dison_storage_v1(plugin,key,value) VALUES (?,?,?) ON CONFLICT(plugin,key) DO UPDATE SET value=excluded.value",
        );
        const remove = db.prepare("DELETE FROM dison_storage_v1 WHERE plugin = ? AND key = ?");
        if (operation === "migrate") {
          const current = currentVersion();
          if (current === Number(encoded)) {
            db.exec("COMMIT");
            return false;
          }
          assertVersion(current, Number(encoded) - 1);
        }
        for (const step of steps) {
          if (step.op === "set") {
            upsert.run(plugin, step.key, encode(step.value));
          } else if (step.op === "delete") {
            remove.run(plugin, step.key);
          } else {
            const row = get.get(plugin, step.key);
            checkStep(step, row !== undefined, row ? decode(row.value) : null);
          }
        }
        if (operation === "migrate") {
          upsert.run(meta, "version", encoded);
          result = true;
        } else {
          result = null;
        }
      } else if (operation === "default") {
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

const port = parentPort;
if (!port) {
  throw new Error("Storage worker requires a parent");
}
const root = workerData as string;
let tail = Promise.resolve();
interface StorageRequest {
  id: number;
  plugin: string;
  operation: Operation;
  key: string;
  encoded: string;
  entries: Entry[];
  steps: Step[];
}

port.on("message", (request: StorageRequest) => {
  tail = tail.then(async () => {
    try {
      const value = await executeSqlite(
        root,
        request.plugin,
        request.operation,
        request.key,
        request.encoded,
        request.entries,
        request.steps,
      );
      port.postMessage({ id: request.id, ok: true, value });
    } catch (error) {
      const code = error instanceof RpcError ? error.code : ErrorCode.Unavailable;
      port.postMessage({ id: request.id, ok: false, code });
    }
  });
});
