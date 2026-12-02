import { randomUUID } from "node:crypto";
import { lstat, mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";

import { parseDocument, stringify } from "yaml";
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
  "useYaml",
].map((method) => "plugin.data." + method);

function isObject(value: Json | undefined): value is Record<string, Json> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function checkedJson(value: unknown, depth = 0): Json {
  if (depth > 32) {
    throw new Error("Config nesting limit");
  }
  if (
    value === null ||
    typeof value === "boolean" ||
    typeof value === "string" ||
    (typeof value === "number" && Number.isFinite(value))
  ) {
    return value;
  }
  if (Array.isArray(value)) {
    return value.map((item) => checkedJson(item, depth + 1));
  }
  if (value && typeof value === "object" && Object.getPrototypeOf(value) === Object.prototype) {
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [key, checkedJson(item, depth + 1)]),
    );
  }
  throw new Error("Unsupported config value");
}

function parseYaml(source: string): Json {
  const document = parseDocument(source, { uniqueKeys: true, schema: "core" });
  if (document.errors.length || document.warnings.length) {
    throw new Error("Invalid YAML configuration");
  }
  return checkedJson(document.toJS({ maxAliasCount: 0 }));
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
    const useYaml = method === "plugin.data.useYaml";
    const bulk = method === "plugin.data.replaceAll" || method === "plugin.data.defaults";
    const fallback = method === "plugin.data.get" && Object.hasOwn(params, "value");
    const key = all || bulk || useYaml ? "" : params.key;
    if (
      !/^[A-Za-z][A-Za-z0-9_-]{0,63}$/.test(name) ||
      (namespace !== "config" && namespace !== "data") ||
      typeof key !== "string" ||
      (!all && !bulk && !useYaml && !/^[A-Za-z0-9_.-]{1,128}$/.test(key)) ||
      (useYaml && namespace !== "config") ||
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
      Object.keys(params).length !== (all || useYaml ? 1 : bulk ? 2 : writes || fallback ? 3 : 2) ||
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
        const yamlFile = join(directory, "config.yml");
        let yaml = false;
        if (namespace === "config") {
          try {
            const info = await lstat(yamlFile);
            if (!info.isFile()) {
              throw new Error("Invalid YAML config path");
            }
            yaml = true;
          } catch (error) {
            if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
              throw error;
            }
          }
        }
        const active = yaml ? yamlFile : file;
        let stored: Record<string, Json> = Object.create(null);
        try {
          const info = await lstat(active);
          if (!info.isFile() || info.size > MAX_BYTES) {
            throw new Error("Invalid data file");
          }
          const bytes = await readFile(active);
          if (bytes.length > MAX_BYTES) {
            throw new Error("Data file too large");
          }
          const parsed: unknown = yaml
            ? parseYaml(bytes.toString("utf8"))
            : checkedJson(JSON.parse(bytes.toString("utf8")));
          if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
            throw new Error("Invalid data object");
          }
          stored = Object.assign(Object.create(null), parsed);
        } catch (error) {
          if (yaml || (error as NodeJS.ErrnoException).code !== "ENOENT") {
            throw error;
          }
        }
        if (useYaml && yaml) {
          return null;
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
        if (useYaml) {
          yaml = true;
        } else if (bulk) {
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
        const encoded = yaml
          ? stringify({ ...stored }, { aliasDuplicateObjects: false })
          : JSON.stringify(stored, null, 2) + "\n";
        if (Buffer.byteLength(encoded) > MAX_BYTES) {
          throw new RpcError(ErrorCode.Overloaded, "Plugin data size limit");
        }
        const temporary = join(directory, ".stage-" + randomUUID());
        try {
          await writeFile(temporary, encoded, { flag: "wx", mode: 0o600 });
          await rename(temporary, yaml ? yamlFile : file);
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
