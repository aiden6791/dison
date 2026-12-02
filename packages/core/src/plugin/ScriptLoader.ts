import { lstat, mkdir, mkdtemp, readFile, realpath, rename, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";

import { compileScript } from "@dison/cli/plugin";

import type { PluginManifest } from "./PluginManifest.js";

async function verifyCache(directory: string, output: Uint8Array): Promise<string> {
  const info = await lstat(directory);
  const entry = join(directory, "Main.mjs");

  if (!info.isDirectory()) {
    throw new Error("Invalid script cache directory");
  }

  const file = await lstat(entry);
  if (
    !file.isFile() ||
    file.size !== output.length ||
    !Buffer.from(output).equals(await readFile(entry))
  ) {
    throw new Error("Script cache integrity mismatch");
  }

  return entry;
}

async function promote(cache: string, digest: string, output: Uint8Array): Promise<string> {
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

  if (exists) {
    return verifyCache(destination, output);
  }

  const temporary = await mkdtemp(join(root, ".stage-"));

  try {
    await writeFile(join(temporary, "Main.mjs"), output, { flag: "wx", mode: 0o600 });

    try {
      await rename(temporary, destination);
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;
      if (code !== "EEXIST" && code !== "ENOTEMPTY") {
        throw error;
      }
    }

    return verifyCache(destination, output);
  } finally {
    await rm(temporary, { recursive: true, force: true });
  }
}

export async function loadScript(file: string, cache: string): Promise<PluginManifest> {
  const { manifest, output, digest } = await compileScript(file);
  const entry = await promote(cache, digest, output);

  return {
    name: manifest.name,
    version: manifest.version,
    entry,
    permissions: manifest.permissions ?? [],
    depend: manifest.depend ?? [],
    softdepend: manifest.softdepend ?? [],
  };
}
