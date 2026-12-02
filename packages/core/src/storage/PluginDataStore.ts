import { randomUUID } from "node:crypto";
import { lstat, mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";

import { ErrorCode, RpcError } from "@dison/protocol";
import type { Json, Params } from "@dison/protocol";

const MAX_BYTES = 262144;

export class PluginDataStore {
  private readonly queues = new Map<string, Promise<unknown>>();

  public constructor(private readonly root: string) {}

  public async execute(name: string, method: string, params: Params): Promise<Json> {
    const namespace = params.namespace;
    const key = params.key;
    if (
      !/^[A-Za-z][A-Za-z0-9_-]{0,63}$/.test(name) ||
      (namespace !== "config" && namespace !== "data") ||
      typeof key !== "string" ||
      !/^[A-Za-z0-9_.-]{1,128}$/.test(key) ||
      !["plugin.data.get", "plugin.data.set", "plugin.data.delete", "plugin.data.default"].includes(
        method,
      )
    ) {
      throw new RpcError(ErrorCode.InvalidParams, "Invalid plugin data operation");
    }
    const writes = method === "plugin.data.set" || method === "plugin.data.default";
    if (
      Object.keys(params).length !== (writes ? 3 : 2) ||
      (writes && !Object.hasOwn(params, "value"))
    ) {
      throw new RpcError(ErrorCode.InvalidParams, "Invalid data parameters");
    }
    const directory = join(this.root, name.toLowerCase());
    const file = join(directory, namespace + ".json");
    const operation = (this.queues.get(file) ?? Promise.resolve())
      .catch(() => {})
      .then(async () => {
        await mkdir(directory, { recursive: true, mode: 0o700 });
        if (!(await lstat(directory)).isDirectory()) {
          throw new Error("Invalid data directory");
        }
        let stored: Record<string, Json> = Object.create(null);
        try {
          const info = await lstat(file);
          if (!info.isFile() || info.size > MAX_BYTES) {
            throw new Error("Invalid data file");
          }
          const bytes = await readFile(file);
          if (bytes.length > MAX_BYTES) {
            throw new Error("Data file too large");
          }
          const parsed: unknown = JSON.parse(bytes.toString("utf8"));
          if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
            throw new Error("Invalid data object");
          }
          stored = Object.assign(Object.create(null), parsed);
        } catch (error) {
          if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
            throw error;
          }
        }
        if (
          method === "plugin.data.get" ||
          (method === "plugin.data.default" && Object.hasOwn(stored, key))
        ) {
          return stored[key] ?? null;
        }
        if (writes) {
          stored[key] = params.value ?? null;
        } else {
          delete stored[key];
        }
        const encoded = JSON.stringify(stored, null, 2) + "\n";
        if (Buffer.byteLength(encoded) > MAX_BYTES) {
          throw new RpcError(ErrorCode.Overloaded, "Plugin data size limit");
        }
        const temporary = join(directory, ".stage-" + randomUUID());
        try {
          await writeFile(temporary, encoded, { flag: "wx", mode: 0o600 });
          await rename(temporary, file);
        } finally {
          await rm(temporary, { force: true });
        }
        return method === "plugin.data.default" ? (stored[key] ?? null) : null;
      });
    this.queues.set(file, operation);
    try {
      return await operation;
    } finally {
      if (this.queues.get(file) === operation) {
        this.queues.delete(file);
      }
    }
  }
}
