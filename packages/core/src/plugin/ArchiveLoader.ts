import {
  lstat,
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  realpath,
  rename,
  rm,
  writeFile,
} from "node:fs/promises";
import { dirname, join } from "node:path";

import { readArchive } from "@dison/cli/plugin";

import type { PluginManifest } from "./PluginManifest.js";

async function verify(root: string, entries: ReadonlyMap<string, Buffer>): Promise<void> {
  if (!(await lstat(root)).isDirectory()) {
    throw new Error("Invalid archive cache");
  }
  const found = new Set<string>();
  async function visit(prefix: string): Promise<void> {
    for (const name of await readdir(join(root, prefix))) {
      const path = prefix ? prefix + "/" + name : name;
      const info = await lstat(join(root, path));
      if (info.isDirectory()) {
        if (![...entries.keys()].some((entry) => entry.startsWith(path + "/"))) {
          throw new Error("Unexpected archive cache directory");
        }
        await visit(path);
      } else {
        const expected = entries.get(path);
        if (
          !info.isFile() ||
          !expected ||
          info.size !== expected.length ||
          !expected.equals(await readFile(join(root, path)))
        ) {
          throw new Error("Archive cache integrity mismatch");
        }
        found.add(path);
      }
    }
  }
  await visit("");
  if (found.size !== entries.size) {
    throw new Error("Incomplete archive cache");
  }
}

export async function loadArchive(path: string, cache: string): Promise<PluginManifest> {
  const { manifest, entries, digest } = await readArchive(path);
  await mkdir(cache, { recursive: true, mode: 0o700 });
  const root = await realpath(cache);
  const destination = join(root, digest);
  let exists = false;
  try {
    await lstat(destination);
    exists = true;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
      throw error;
    }
  }
  if (!exists) {
    const stage = await mkdtemp(join(root, ".stage-"));
    try {
      for (const [name, bytes] of entries) {
        const target = join(stage, name);
        await mkdir(dirname(target), { recursive: true, mode: 0o700 });
        await writeFile(target, bytes, { flag: "wx", mode: 0o600 });
      }
      try {
        await rename(stage, destination);
      } catch (error) {
        if (!["EEXIST", "ENOTEMPTY"].includes((error as NodeJS.ErrnoException).code ?? "")) {
          throw error;
        }
      }
    } finally {
      await rm(stage, { recursive: true, force: true });
    }
  }
  await verify(destination, entries);
  return {
    name: manifest.name,
    version: manifest.version,
    entry: join(destination, manifest.main),
    resourceRoot: join(destination, "resources"),
    permissions: manifest.permissions ?? [],
    depend: manifest.depend ?? [],
    softdepend: manifest.softdepend ?? [],
  };
}
