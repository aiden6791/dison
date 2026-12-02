import { isDeepStrictEqual } from "node:util";

import { ErrorCode, RpcError } from "@dison/protocol";
import type { Json } from "@dison/protocol";

export type StorageDriver = "sqlite" | "postgresql";
export type Operation =
  | "get"
  | "set"
  | "delete"
  | "default"
  | "has"
  | "import"
  | "transaction"
  | "version"
  | "migrate"
  | "snapshot"
  | "restore";
export type Entry = [string, string];
export type Step =
  | { op: "set" | "expect"; key: string; value: Json }
  | { op: "delete" | "expectMissing"; key: string };

const MAX_VALUE = 65536;
export const schema =
  "CREATE TABLE IF NOT EXISTS dison_storage_v1 (plugin TEXT NOT NULL, key TEXT NOT NULL, value TEXT NOT NULL, PRIMARY KEY(plugin, key))";

export function validKey(key: unknown): key is string {
  return typeof key === "string" && /^[A-Za-z0-9_.-]{1,128}$/.test(key);
}

export function encode(value: Json): string {
  const encoded = JSON.stringify(value);
  if (Buffer.byteLength(encoded) > MAX_VALUE) {
    throw new RpcError(ErrorCode.Overloaded, "SQL storage value size limit");
  }
  return encoded;
}

export function decode(value: unknown): Json {
  if (typeof value !== "string" || Buffer.byteLength(value) > MAX_VALUE) {
    throw new Error("Invalid stored value");
  }
  return JSON.parse(value) as Json;
}

export function parseSteps(value: Json | undefined): Step[] {
  if (!Array.isArray(value) || value.length < 1 || value.length > 16) {
    throw new RpcError(ErrorCode.InvalidParams, "Expected 1 to 16 transaction operations");
  }
  if (Buffer.byteLength(JSON.stringify(value)) > 131072) {
    throw new RpcError(ErrorCode.Overloaded, "Transaction size limit");
  }
  return value.map((step): Step => {
    if (!step || typeof step !== "object" || Array.isArray(step) || !validKey(step.key)) {
      throw new RpcError(ErrorCode.InvalidParams, "Invalid transaction operation");
    }
    if (step.op === "set" || step.op === "expect") {
      if (Object.keys(step).length !== 3 || !Object.hasOwn(step, "value")) {
        throw new RpcError(ErrorCode.InvalidParams, "Invalid transaction value");
      }
      const value = step.value ?? null;
      encode(value);
      return { op: step.op, key: step.key, value };
    }
    if ((step.op === "delete" || step.op === "expectMissing") && Object.keys(step).length === 2) {
      return { op: step.op, key: step.key };
    }
    throw new RpcError(ErrorCode.InvalidParams, "Invalid transaction operation");
  });
}

export function checkStep(step: Step, exists: boolean, actual: Json): void {
  if (
    (step.op === "expectMissing" && exists) ||
    (step.op === "expect" && (!exists || !isDeepStrictEqual(actual, step.value)))
  ) {
    throw new RpcError(ErrorCode.Conflict, "Storage transaction precondition failed");
  }
}

export function storageVersion(value: unknown): number {
  const maximum = 2147483647;
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 0 || value > maximum) {
    throw new RpcError(ErrorCode.InvalidParams, "Invalid storage version");
  }
  return value;
}

export function assertVersion(actual: number, expected: number): void {
  if (actual !== expected) {
    throw new RpcError(ErrorCode.Conflict, "Storage version conflict");
  }
}

export function snapshot(version: number, rows: { key: string; value: unknown }[]): Json {
  if (rows.length > 1024) {
    throw new RpcError(ErrorCode.Overloaded, "Storage snapshot key limit");
  }
  const result = {
    version,
    values: Object.fromEntries(rows.map((row) => [row.key, decode(row.value)])),
  };
  if (Buffer.byteLength(JSON.stringify(result)) > 131072) {
    throw new RpcError(ErrorCode.Overloaded, "Storage snapshot size limit");
  }
  return result;
}

export function parseSnapshot(value: Json | undefined): { version: number; entries: Entry[] } {
  if (
    !value ||
    typeof value !== "object" ||
    Array.isArray(value) ||
    Object.keys(value).length !== 2 ||
    !value.values ||
    typeof value.values !== "object" ||
    Array.isArray(value.values)
  ) {
    throw new RpcError(ErrorCode.InvalidParams, "Invalid storage snapshot");
  }
  const count = Object.keys(value.values).length;
  const bytes = Buffer.byteLength(JSON.stringify(value));
  if (count > 1024 || bytes > 131072) {
    throw new RpcError(ErrorCode.Overloaded, "Storage snapshot limit");
  }
  const entries = Object.entries(value.values).map(([key, item]): Entry => {
    if (!validKey(key)) {
      throw new RpcError(ErrorCode.InvalidParams, "Invalid snapshot key");
    }
    return [key, encode(item)];
  });
  return { version: storageVersion(value.version), entries };
}
