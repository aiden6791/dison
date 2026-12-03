import { lstat, open, realpath } from "node:fs/promises";
import { join, resolve } from "node:path";

import { ErrorCode, RpcError } from "@dison/protocol";

const MAX_RESOURCE_BYTES = 32768;

export async function readPluginResource(root: string | undefined, path: string): Promise<string> {
  if (
    !root ||
    path.length > 240 ||
    !path.split("/").every((part) => /^[A-Za-z0-9_][A-Za-z0-9_.-]{0,79}$/.test(part))
  ) {
    throw new RpcError(ErrorCode.InvalidParams, "Invalid resource path");
  }
  const directory = resolve(root);
  let candidate = directory;
  try {
    if (!(await lstat(directory)).isDirectory() || (await realpath(directory)) !== directory) {
      throw new Error("Invalid resource root");
    }
    const parts = path.split("/");
    for (const [index, part] of parts.entries()) {
      candidate = join(candidate, part);
      const info = await lstat(candidate);
      if (index === parts.length - 1 ? !info.isFile() : !info.isDirectory()) {
        throw new Error("Invalid resource entry");
      }
    }
    const file = await open(candidate, "r");
    try {
      const info = await file.stat();
      if (!info.isFile() || info.size > MAX_RESOURCE_BYTES) {
        throw new Error("Resource exceeds size limit");
      }
      const bytes = Buffer.alloc(MAX_RESOURCE_BYTES + 1);
      const { bytesRead } = await file.read(bytes, 0, bytes.length, 0);
      if (bytesRead > MAX_RESOURCE_BYTES) {
        throw new Error("Resource exceeds size limit");
      }
      return new TextDecoder("utf-8", { fatal: true }).decode(bytes.subarray(0, bytesRead));
    } finally {
      await file.close();
    }
  } catch {
    throw new RpcError(ErrorCode.Unavailable, "Resource unavailable");
  }
}
