import { createHash, randomUUID } from "node:crypto";
import { link, lstat, readFile, readdir, realpath, rm, writeFile } from "node:fs/promises";
import { dirname, extname, join, resolve } from "node:path";

import { parse } from "yaml";

import { parseManifest, validatePlugin } from "./manifest.js";
import type { Manifest } from "./manifest.js";
import { checkArchivePath, decodeZip, encodeZip, MAX_ARCHIVE_BYTES } from "./zip.js";

export interface PluginArchive {
  readonly manifest: Manifest;
  readonly entries: ReadonlyMap<string, Buffer>;
  readonly digest: string;
}

function hash(bytes: Buffer): string {
  return createHash("sha256").update(bytes).digest("hex");
}

function indexBytes(entries: ReadonlyMap<string, Buffer>): Buffer {
  return Buffer.from(
    JSON.stringify({
      format: 1,
      files: Object.fromEntries(
        [...entries]
          .sort(([a], [b]) => a.localeCompare(b, "en"))
          .map(([path, bytes]) => [path, hash(bytes)]),
      ),
    }) + "\n",
  );
}

function permitted(path: string, main: string): boolean {
  return (
    path === "plugin.yml" ||
    path === main ||
    path.startsWith("resources/") ||
    path.startsWith("LICENSES/")
  );
}

export async function readArchive(path: string): Promise<PluginArchive> {
  const info = await lstat(path);
  if (extname(path) !== ".dison" || !info.isFile() || info.size > MAX_ARCHIVE_BYTES) {
    throw new Error("Invalid .dison archive");
  }
  const bytes = await readFile(path);
  const entries = decodeZip(bytes);
  const metadata = entries.get("plugin.yml");
  const index = entries.get("manifest.json");
  if (!metadata || metadata.length > 65536 || !index || index.length > 131072) {
    throw new Error("Missing or oversized archive metadata");
  }
  const manifest = parseManifest(parse(metadata.toString("utf8"), { maxAliasCount: 0 }));
  const payload = new Map(entries);
  payload.delete("manifest.json");
  if (
    !manifest.main.startsWith("dist/") ||
    !payload.has(manifest.main) ||
    [...payload.keys()].some((name) => !permitted(name, manifest.main))
  ) {
    throw new Error("Invalid archive payload");
  }
  const supplied: unknown = JSON.parse(index.toString("utf8"));
  const canonical: unknown = JSON.parse(indexBytes(payload).toString("utf8"));
  // Canonical index ordering is part of format 1.
  if (JSON.stringify(supplied) !== JSON.stringify(canonical)) {
    throw new Error("Archive SHA-256 index mismatch");
  }
  return { manifest, entries, digest: hash(bytes) };
}

async function collect(
  root: string,
  path: string,
  entries: Map<string, Buffer>,
  required: boolean,
): Promise<void> {
  checkArchivePath(path);
  const target = join(root, path);
  let info;
  try {
    info = await lstat(target);
  } catch (error) {
    if (!required && (error as NodeJS.ErrnoException).code === "ENOENT") {
      return;
    }
    throw error;
  }
  if (info.isDirectory()) {
    for (const name of await readdir(target)) {
      await collect(root, path + "/" + name, entries, true);
    }
    return;
  }
  if (
    !info.isFile() ||
    info.size > 8 * 1024 * 1024 ||
    entries.size >= 511 ||
    (await realpath(target)) !== target
  ) {
    throw new Error("Invalid pack input file");
  }
  const bytes = await readFile(target);
  const total = [...entries.values()].reduce((sum, value) => sum + value.length, bytes.length);
  if (bytes.length > 8 * 1024 * 1024 || total > MAX_ARCHIVE_BYTES) {
    throw new Error("Pack size limit");
  }
  entries.set(path, bytes);
}

export async function packPlugin(directory: string, output?: string): Promise<string> {
  const root = await realpath(directory);
  const manifest = await validatePlugin(root);
  if (!manifest.main.startsWith("dist/")) {
    throw new Error("Archive main must be under dist/");
  }
  const entries = new Map<string, Buffer>();
  await collect(root, "plugin.yml", entries, true);
  await collect(root, manifest.main, entries, true);
  await collect(root, "resources", entries, false);
  await collect(root, "LICENSES", entries, false);
  entries.set("manifest.json", indexBytes(entries));
  const destination = resolve(
    output ?? join(root, manifest.name + "-" + manifest.version + ".dison"),
  );
  if (extname(destination) !== ".dison") {
    throw new Error("Output must have .dison extension");
  }
  const temporary = join(dirname(destination), ".dison-pack-" + randomUUID());
  try {
    await writeFile(temporary, encodeZip(entries), { flag: "wx", mode: 0o600 });
    // A hard link publishes atomically without overwriting an existing package.
    await link(temporary, destination);
    return destination;
  } finally {
    await rm(temporary, { force: true });
  }
}
