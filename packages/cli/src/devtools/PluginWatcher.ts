import { createHash } from "node:crypto";
import { lstat, readdir, readFile, realpath } from "node:fs/promises";
import { dirname, join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";

import { buildPlugin } from "../plugin/build.js";
import { readManifest } from "../plugin/manifest.js";
import { control } from "../core/control.js";

export class PluginWatcher {
  public constructor(
    private readonly runtime: string,
    private readonly project: string,
  ) {}

  public async fingerprint(): Promise<string> {
    const hash = createHash("sha256");
    let files = 0;
    let bytes = 0;
    const visit = async (path: string, name: string): Promise<void> => {
      const info = await lstat(path);
      if (info.isDirectory()) {
        for (const child of (await readdir(path)).sort()) {
          await visit(join(path, child), name + "/" + child);
        }
        return;
      }
      files += 1;
      bytes += info.size;
      if (!info.isFile() || files > 512 || bytes > 16 * 1024 * 1024) {
        throw new Error("Invalid or oversized watch input");
      }
      hash
        .update(JSON.stringify(name))
        .update("\0")
        .update(await readFile(path))
        .update("\0");
    };
    await visit(join(this.project, "plugin.yml"), "plugin.yml");
    await visit(join(this.project, "src"), "src");
    return hash.digest("hex");
  }

  public async run(signal: AbortSignal, report: (message: string) => void): Promise<void> {
    const root = await realpath(join(this.runtime, "plugins"));
    const project = await realpath(this.project);
    if (dirname(project) !== root) {
      throw new Error("Watch only supports a direct plugin directory in the selected runtime");
    }
    const name = (await readManifest(project)).name;
    await control(this.runtime, "status");
    let previous: string | undefined;
    while (!signal.aborted) {
      try {
        const next = await this.fingerprint();
        if (next !== previous) {
          previous = next;
          if ((await readManifest(project)).name !== name) {
            throw new Error("Plugin rename requires a manual restart");
          }
          await buildPlugin(project);
          if (!signal.aborted && next === (await this.fingerprint())) {
            await control(this.runtime, "reload", name);
            report("Reloaded " + name);
          }
        }
      } catch (error) {
        report(error instanceof Error ? error.message : "Watch operation failed");
      }
      await delay(750, undefined, { signal }).catch((error) => {
        if (!signal.aborted) {
          throw error;
        }
      });
    }
  }
}
