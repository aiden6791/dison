import { lstat, mkdir, open, realpath, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";

import { ErrorCode, RpcError } from "@dison/protocol";

const MAX_RESOURCE_BYTES = 32768;
const MAX_COPY_BYTES = 8 * 1024 * 1024;

function safeParts(path: string): string[] {
  const parts = path.split("/");
  if (
    path.length > 240 ||
    !parts.every(
      (part) =>
        /^[A-Za-z0-9_][A-Za-z0-9_.-]{0,79}$/.test(part) &&
        !part.endsWith(".") &&
        !/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(part),
    )
  ) {
    throw new RpcError(ErrorCode.InvalidParams, "Invalid resource path");
  }
  return parts;
}

async function readBytes(root: string | undefined, path: string, limit: number): Promise<Buffer> {
  const parts = safeParts(path);
  if (!root) {
    throw new RpcError(ErrorCode.InvalidParams, "No packaged resources");
  }
  const directory = resolve(root);
  let candidate = directory;
  try {
    if (!(await lstat(directory)).isDirectory() || (await realpath(directory)) !== directory) {
      throw new Error("Invalid resource root");
    }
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
      if (!info.isFile() || info.size > limit) {
        throw new Error("Resource exceeds size limit");
      }
      const bytes = Buffer.alloc(limit + 1);
      let offset = 0;
      while (offset < bytes.length) {
        const { bytesRead } = await file.read(bytes, offset, bytes.length - offset, offset);
        if (bytesRead === 0) {
          break;
        }
        offset += bytesRead;
      }
      if (offset > limit) {
        throw new Error("Resource exceeds size limit");
      }
      return bytes.subarray(0, offset);
    } finally {
      await file.close();
    }
  } catch {
    throw new RpcError(ErrorCode.Unavailable, "Resource unavailable");
  }
}

export async function readPluginResource(root: string | undefined, path: string): Promise<string> {
  const bytes = await readBytes(root, path, MAX_RESOURCE_BYTES);
  return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
}

async function ensureDirectory(path: string): Promise<void> {
  try {
    await mkdir(path, { mode: 0o700 });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "EEXIST") {
      throw error;
    }
  }
  if (!(await lstat(path)).isDirectory() || (await realpath(path)) !== path) {
    throw new Error("Unsafe resource data directory");
  }
}

export async function savePluginResource(
  source: string | undefined,
  dataRoot: string,
  plugin: string,
  path: string,
  destination: string,
): Promise<boolean> {
  const parts = safeParts(destination);
  if (!/^[A-Za-z][A-Za-z0-9_-]{0,63}$/.test(plugin)) {
    throw new Error("Invalid plugin");
  }
  const bytes = await readBytes(source, path, MAX_COPY_BYTES);
  let target = resolve(dataRoot);
  await ensureDirectory(target);
  for (const part of [plugin.toLowerCase(), "resources", ...parts.slice(0, -1)]) {
    target = join(target, part);
    await ensureDirectory(target);
  }
  const file = join(target, parts[parts.length - 1]!);
  if (dirname(file) !== target) {
    throw new Error("Invalid destination");
  }
  try {
    await writeFile(file, bytes, { flag: "wx", mode: 0o600 });
    return true;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "EEXIST" && (await lstat(file)).isFile()) {
      return false;
    }
    throw error;
  }
}
