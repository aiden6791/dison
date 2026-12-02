import { readdir, readFile, realpath } from "node:fs/promises";
import { resolve, relative, isAbsolute, extname } from "node:path";

import { parse } from "yaml";
import { z } from "zod";

import type { PluginManifest } from "./PluginManifest.js";

const manifestSchema = z.object({
  name: z.string().regex(/^[A-Za-z][A-Za-z0-9_-]{0,63}$/),
  version: z.string().regex(/^\d+\.\d+\.\d+$/),
  api: z.literal("1"),
  main: z.string().min(1),
  depend: z.array(z.string()).max(0).optional(),
  softdepend: z.array(z.string()).max(0).optional(),
  permissions: z.array(z.literal("discord.message.reply")).max(1).optional(),
});

export class PluginLoader {
  public constructor(private readonly directory: string) {}

  public async discover(
    onError: (name: string, error: unknown) => Promise<void>,
  ): Promise<PluginManifest[]> {
    const manifests: PluginManifest[] = [];

    for (const entry of await readdir(this.directory, { withFileTypes: true })) {
      if (!entry.isDirectory()) {
        continue;
      }

      try {
        manifests.push(await this.load(resolve(this.directory, entry.name)));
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

    return unique.sort((a, b) => a.name.localeCompare(b.name));
  }

  private async load(directory: string): Promise<PluginManifest> {
    const root = await realpath(directory);
    const source = await readFile(resolve(root, "plugin.yml"), "utf8");
    const manifest = manifestSchema.parse(parse(source, { maxAliasCount: 0 }));

    if (isAbsolute(manifest.main)) {
      throw new Error("Absolute entry point");
    }

    const entry = await realpath(resolve(root, manifest.main));
    const location = relative(root, entry);

    if (
      !location ||
      location === ".." ||
      location.startsWith("../") ||
      location.startsWith("..\\") ||
      isAbsolute(location) ||
      extname(entry) !== ".mjs"
    ) {
      throw new Error("Invalid compiled plugin entry point");
    }

    return {
      name: manifest.name,
      version: manifest.version,
      entry,
      permissions: manifest.permissions ?? [],
    };
  }
}
