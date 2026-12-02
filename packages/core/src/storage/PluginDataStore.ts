import { randomUUID } from "node:crypto";
import { lstat, mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";

import { ErrorCode, RpcError } from "@dison/protocol";
import type { Json, Params } from "@dison/protocol";

const MAX_BYTES = 262144;
const methods = [
  "get",
  "set",
  "delete",
  "default",
  "has",
  "all",
  "replaceAll",
  "defaults",
  "nestedGet",
  "nestedSet",
  "nestedDelete",
].map((method) => "plugin.data." + method);

function isObject(value: Json | undefined): value is Record<string, Json> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function fillDefaults(target: Record<string, Json>, defaults: Record<string, Json>): void {
  for (const [key, value] of Object.entries(defaults)) {
    if (!Object.hasOwn(target, key)) {
      Object.defineProperty(target, key, {
        value,
        enumerable: true,
        configurable: true,
        writable: true,
      });
      continue;
    }
    const current = target[key];
    if (isObject(current) && isObject(value)) {
      fillDefaults(current, value);
    }
  }
}

export class PluginDataStore {
  private readonly queues = new Map<string, Promise<unknown>>();

  public constructor(private readonly root: string) {}

  public async execute(name: string, method: string, params: Params): Promise<Json> {
    const namespace = params.namespace;
    const all = method === "plugin.data.all";
    const bulk = method === "plugin.data.replaceAll" || method === "plugin.data.defaults";
    const fallback = method === "plugin.data.get" && Object.hasOwn(params, "value");
    const key = all || bulk ? "" : params.key;
    if (
      !/^[A-Za-z][A-Za-z0-9_-]{0,63}$/.test(name) ||
      (namespace !== "config" && namespace !== "data") ||
      typeof key !== "string" ||
      (!all && !bulk && !/^[A-Za-z0-9_.-]{1,128}$/.test(key)) ||
      !methods.includes(method)
    ) {
      throw new RpcError(ErrorCode.InvalidParams, "Invalid plugin data operation");
    }
    const writes = [
      "plugin.data.set",
      "plugin.data.default",
      "plugin.data.nestedGet",
      "plugin.data.nestedSet",
    ].includes(method);
    if (
      Object.keys(params).length !== (all ? 1 : bulk ? 2 : writes || fallback ? 3 : 2) ||
      (writes && !Object.hasOwn(params, "value")) ||
      (bulk &&
        (!isObject(params.value) ||
          Object.keys(params.value).some((name) => !/^[A-Za-z0-9_.-]{1,128}$/.test(name))))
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
        if (all) {
          if (Buffer.byteLength(JSON.stringify(stored)) > MAX_BYTES - 1024) {
            throw new RpcError(ErrorCode.Overloaded, "Data response too large");
          }
          return stored;
        }
        if (method === "plugin.data.has") {
          return Object.hasOwn(stored, key);
        }
        if (bulk) {
          const values = params.value as Record<string, Json>;
          if (method === "plugin.data.replaceAll") {
            stored = Object.assign(Object.create(null), values);
          } else {
            fillDefaults(stored, values);
          }
        } else if (method.startsWith("plugin.data.nested")) {
          const parts = key.split(".");
          if (
            parts.length > 16 ||
            parts.some((part) => !part || ["__proto__", "constructor", "prototype"].includes(part))
          ) {
            throw new RpcError(ErrorCode.InvalidParams, "Invalid nested key");
          }
          let current = stored;
          for (const part of parts.slice(0, -1)) {
            const child = Object.hasOwn(current, part) ? current[part] : undefined;
            if (!isObject(child)) {
              if (method === "plugin.data.nestedGet") {
                return params.value ?? null;
              }
              if (method === "plugin.data.nestedDelete") {
                return null;
              }
              if (child !== undefined) {
                throw new RpcError(ErrorCode.InvalidParams, "Nested key crosses a scalar");
              }
              current[part] = Object.create(null) as Record<string, Json>;
            }
            current = current[part] as Record<string, Json>;
          }
          const leaf = parts[parts.length - 1]!;
          if (method === "plugin.data.nestedGet") {
            return Object.hasOwn(current, leaf) ? (current[leaf] ?? null) : (params.value ?? null);
          }
          if (method === "plugin.data.nestedSet") {
            current[leaf] = params.value ?? null;
          } else {
            delete current[leaf];
          }
        } else if (
          method === "plugin.data.get" ||
          (method === "plugin.data.default" && Object.hasOwn(stored, key))
        ) {
          return Object.hasOwn(stored, key) ? (stored[key] ?? null) : (params.value ?? null);
        } else if (writes) {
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
