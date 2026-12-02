import {
  link,
  lstat,
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  rename,
  rm,
  unlink,
  writeFile,
} from "node:fs/promises";
import { join } from "node:path";
import { createHash } from "node:crypto";

import { readArchive } from "@dison/cli/plugin";
import { bootstrap } from "../bootstrap/bootstrap.js";
import { ConfigManager } from "../config/ConfigManager.js";
import { InstanceLock } from "../runtime/InstanceLock.js";
import { loadArchive } from "./ArchiveLoader.js";
import { resolveDependencies } from "./DependencyGraph.js";
import { pluginKey } from "./DisabledPlugins.js";
import { PluginLoader } from "./PluginLoader.js";

async function exists(path: string): Promise<boolean> {
  try {
    await lstat(path);
    return true;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      return false;
    }
    throw error;
  }
}

function digest(bytes: Buffer): string {
  return createHash("sha256").update(bytes).digest("hex");
}

export type PackageOperation = "install" | "update" | "rollback" | "uninstall" | "backups";

/** Offline, lock-protected archive management. Loose scripts/directories remain operator-owned. */
export async function managePackage(
  root: string,
  operation: PackageOperation,
  argument: string,
  revision?: string,
) {
  await bootstrap(root);
  const lock = new InstanceLock(root);
  await lock.acquire();
  try {
    const config = await new ConfigManager(root).load();
    if (!config.pluginFormats.archive) {
      throw new Error("Archive plugins are disabled");
    }
    const cache = join(root, "cache", "archives");
    const directory = join(root, "plugins");
    const loader = new PluginLoader(directory, {
      ...config.pluginFormats,
      cacheDirectory: join(root, "cache", "scripts"),
      archiveCacheDirectory: cache,
    });
    const incoming =
      operation === "install" || operation === "update" ? await readArchive(argument) : undefined;
    const key = pluginKey(incoming?.manifest.name ?? argument);
    const target = join(directory, key + ".dison");
    const backups = join(root, "backups", "plugins", key);
    await mkdir(backups, { recursive: true, mode: 0o700 });
    if (operation === "backups") {
      const versions = [];
      for (const file of await readdir(backups)) {
        if (/^[a-f0-9]{64}\.dison$/.test(file)) {
          const archive = await readArchive(join(backups, file));
          if (archive.digest !== file.slice(0, -6) || pluginKey(archive.manifest.name) !== key) {
            throw new Error("Backup integrity mismatch");
          }
          versions.push({ version: archive.manifest.version, digest: archive.digest });
        }
      }
      return { name: key, backups: versions };
    }

    const current = await loader.discover(async () => {
      throw new Error("Installed plugin preflight failed");
    });
    const existing = current.find((manifest) => pluginKey(manifest.name) === key);
    const present = await exists(target);
    if (operation === "install" ? existing || present : !existing || !present) {
      throw new Error("Plugin already exists or is not a managed archive");
    }
    const old = present ? await readArchive(target) : undefined;
    if (old && pluginKey(old.manifest.name) !== key) {
      throw new Error("Installed archive identity mismatch");
    }
    if (operation === "rollback" && (!revision || !/^[a-f0-9]{64}$/.test(revision))) {
      throw new Error("Rollback requires a backup SHA-256 digest");
    }

    const stage = await mkdtemp(join(backups, ".stage-"));
    try {
      const staged = join(stage, "candidate.dison");
      let candidate;
      if (operation !== "uninstall") {
        const input = operation === "rollback" ? join(backups, revision + ".dison") : argument;
        const parsed = operation === "rollback" ? await readArchive(input) : incoming!;
        const bytes = await readFile(input);
        if (
          digest(bytes) !== parsed.digest ||
          (operation === "rollback" && parsed.digest !== revision) ||
          pluginKey(parsed.manifest.name) !== key
        ) {
          throw new Error("Candidate archive changed or has wrong identity");
        }
        if (old?.digest === parsed.digest) {
          throw new Error("Archive already installed");
        }
        await writeFile(staged, bytes, { flag: "wx", mode: 0o600 });
        candidate = await loadArchive(staged, cache);
      }
      const proposed = current.filter((manifest) => pluginKey(manifest.name) !== key);
      if (candidate) {
        proposed.push(candidate);
      }
      if (proposed.length > 128 || resolveDependencies(proposed).rejected.size) {
        throw new Error("Package change would break plugin dependencies");
      }
      if (old) {
        const bytes = await readFile(target);
        if (digest(bytes) !== old.digest) {
          throw new Error("Installed archive changed");
        }
        const backup = join(backups, old.digest + ".dison");
        const stagedBackup = join(stage, "previous.dison");
        await writeFile(stagedBackup, bytes, { flag: "wx", mode: 0o600 });
        try {
          await link(stagedBackup, backup);
        } catch (error) {
          if (
            (error as NodeJS.ErrnoException).code !== "EEXIST" ||
            (await readArchive(backup)).digest !== old.digest
          ) {
            throw error;
          }
        }
      }
      if (operation === "uninstall") {
        await unlink(target);
      } else if (operation === "install") {
        await link(staged, target);
      } else {
        await rename(staged, target);
      }
      return {
        name: key,
        operation,
        version: candidate?.version ?? null,
        previous: old?.digest ?? null,
      };
    } finally {
      await rm(stage, { recursive: true, force: true });
    }
  } finally {
    await lock.release();
  }
}
