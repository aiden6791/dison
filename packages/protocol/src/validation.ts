import { ErrorCode, MAX_PAYLOAD_BYTES, PROTOCOL_VERSION } from "./constants.js";
import { RpcError } from "./RpcError.js";
import type { Envelope, Json, Params } from "./types.js";

function isRecord(value: unknown): value is Record<string, unknown> {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value) &&
    (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null)
  );
}

function isJson(value: unknown, depth = 0): value is Json {
  if (depth > 32) {
    return false;
  }

  if (value === null || typeof value === "string" || typeof value === "boolean") {
    return true;
  }

  if (typeof value === "number") {
    return Number.isFinite(value);
  }

  if (Array.isArray(value)) {
    if (Object.keys(value).length !== value.length) {
      return false;
    }
    for (let index = 0; index < value.length; index += 1) {
      if (!Object.hasOwn(value, index) || !isJson(value[index], depth + 1)) {
        return false;
      }
    }
    return true;
  }

  return isRecord(value) && Object.values(value).every((item) => isJson(item, depth + 1));
}

function hasExactKeys(value: Record<string, unknown>, keys: string[]): boolean {
  return (
    Object.keys(value).length === keys.length && keys.every((key) => Object.hasOwn(value, key))
  );
}

function invalidEnvelope(): RpcError {
  return new RpcError(ErrorCode.InvalidRequest, "Invalid envelope");
}

export function parseEnvelope(value: unknown): Envelope {
  if (
    !isRecord(value) ||
    !isJson(value) ||
    new TextEncoder().encode(JSON.stringify(value)).length > MAX_PAYLOAD_BYTES ||
    value.jsonrpc !== "2.0"
  ) {
    throw invalidEnvelope();
  }

  const hasId = Object.hasOwn(value, "id");

  if (hasId && (typeof value.id !== "string" || !value.id || value.id.length > 128)) {
    throw invalidEnvelope();
  }

  if (Object.hasOwn(value, "method")) {
    const keys = hasId ? ["jsonrpc", "id", "method", "params"] : ["jsonrpc", "method", "params"];

    if (
      !hasExactKeys(value, keys) ||
      typeof value.method !== "string" ||
      !/^[a-z][a-zA-Z0-9.]{0,127}$/.test(value.method) ||
      !isRecord(value.params)
    ) {
      throw invalidEnvelope();
    }
  } else {
    const validResult = hasExactKeys(value, ["jsonrpc", "id", "result"]);
    const validError =
      hasExactKeys(value, ["jsonrpc", "id", "error"]) &&
      isRecord(value.error) &&
      hasExactKeys(value.error, ["code", "message"]) &&
      Number.isSafeInteger(value.error.code) &&
      typeof value.error.message === "string";

    if (!hasId || (!validResult && !validError)) {
      throw invalidEnvelope();
    }
  }

  return value as Envelope;
}

export function validateHandshake(params: Params, generation: string): void {
  if (!hasExactKeys(params, ["version", "generation"]) || params.generation !== generation) {
    throw new RpcError(ErrorCode.InvalidParams, "Invalid handshake");
  }

  if (params.version !== PROTOCOL_VERSION) {
    throw new RpcError(ErrorCode.IncompatibleVersion, "Unsupported protocol");
  }
}

export function authorizeMethod(
  method: string,
  allowed: ReadonlyMap<string, string | null>,
  capabilities: ReadonlySet<string>,
): void {
  if (!allowed.has(method)) {
    throw new RpcError(ErrorCode.MethodNotFound, "Unknown method");
  }

  const capability = allowed.get(method);

  if (capability && !capabilities.has(capability)) {
    throw new RpcError(ErrorCode.PermissionDenied, "Permission denied");
  }
}
