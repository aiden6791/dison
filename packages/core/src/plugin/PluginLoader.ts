import { readdir, realpath } from "node:fs/promises";
import { resolve } from "node:path";

import { isScriptFile, validatePlugin } from "@dison/cli/plugin";

import type { PluginManifest } from "./PluginManifest.js";
import { resolveDependencies } from "./DependencyGraph.js";
import { loadArchive } from "./ArchiveLoader.js";
import { loadScript } from "./ScriptLoader.js";

interface LoaderOptions {
  readonly directory?: boolean;
  readonly script?: boolean;
  readonly archive?: boolean;
  readonly archiveCacheDirectory?: string;
  readonly cacheDirectory?: string;
}

export class PluginLoader {
  public constructor(
    private readonly directory: string,
    private readonly options: LoaderOptions = {},
  ) {}

  public async discover(
    onError: (name: string, error: unknown) => Promise<void>,
  ): Promise<PluginManifest[]> {
    const manifests: PluginManifest[] = [];
    const cache = this.options.cacheDirectory ?? resolve(this.directory, "../cache/scripts");

    const archiveCache =
      this.options.archiveCacheDirectory ?? resolve(this.directory, "../cache/archives");

    const candidates = (await readdir(this.directory, { withFileTypes: true })).filter(
      (entry) =>
        (entry.isDirectory() && this.options.directory !== false) ||
        (entry.isFile() && this.options.script !== false && isScriptFile(entry.name)) ||
        (entry.isFile() && this.options.archive !== false && entry.name.endsWith(".dison")),
    );
    if (candidates.length > 128) {
      throw new Error("Plugin count exceeds 128");
    }

    for (const entry of candidates) {
      const path = resolve(this.directory, entry.name);

      try {
        if (entry.isDirectory() && this.options.directory !== false) {
          manifests.push(await this.load(path));
        } else if (entry.isFile() && this.options.script !== false && isScriptFile(entry.name)) {
          manifests.push(await loadScript(path, cache));
        } else if (
          entry.isFile() &&
          this.options.archive !== false &&
          entry.name.endsWith(".dison")
        ) {
          manifests.push(await loadArchive(path, archiveCache));
        }
      } catch (error) {
        await onError(entry.name, error);
      }
    }

    const counts = new Map<string, number>();

    for (const manifest of manifests) {
      const name = manifest.name.toLowerCase();
      counts.set(name, (counts.get(name) ?? 0) + 1);
    }

    const unique: PluginManifest[] = [];

    for (const manifest of manifests) {
      if (counts.get(manifest.name.toLowerCase()) !== 1) {
        await onError(manifest.name, new Error("Duplicate plugin name"));
      } else {
        unique.push(manifest);
      }
    }

    const { ordered, rejected } = resolveDependencies(unique);
    for (const [name, reason] of rejected) {
      await onError(name, new Error(reason));
    }
    return ordered;
  }

  private async load(directory: string): Promise<PluginManifest> {
    const root = await realpath(directory);
    const manifest = await validatePlugin(root);

    return {
      name: manifest.name,
      version: manifest.version,
      entry: await realpath(resolve(root, manifest.main)),
      resourceRoot: resolve(root, "resources"),
      permissions: manifest.permissions ?? [],
      depend: manifest.depend ?? [],
      softdepend: manifest.softdepend ?? [],
    };
  }
}
