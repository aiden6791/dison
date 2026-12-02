import { lstat, mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, extname, join, resolve } from "node:path";

import { stringify } from "yaml";
import { z } from "zod";

import { packPlugin, readArchive } from "../plugin/archive.js";
import { buildPlugin } from "../plugin/build.js";
import { compileScript, isScriptFile } from "../plugin/script.js";
import { checkArchivePath } from "../plugin/zip.js";

const detail = z.object({
  name: z.string(),
  state: z.string(),
  permissions: z.array(z.string()),
  grantedPermissions: z.array(z.string()),
  events: z.array(z.string()),
});
const statusSchema = z.object({ details: z.array(detail) });
type Detail = z.infer<typeof detail>;

export class DevTools {
  public constructor(private readonly status: () => Promise<unknown>) {}

  public static async make(project: string, output: string): Promise<string> {
    const destination = resolve(output);
    if (extname(destination) !== ".dison") {
      throw new Error("Output must have .dison extension");
    }
    const info = await lstat(project);
    if (info.isDirectory()) {
      await buildPlugin(project);
      return packPlugin(project, destination);
    }
    if (!info.isFile() || !isScriptFile(project)) {
      throw new Error("Expected a plugin project or DocBlock script");
    }
    const compiled = await compileScript(project);
    const staging = await mkdtemp(join(tmpdir(), "dison-devtools-"));
    try {
      await mkdir(join(staging, "dist"));
      const manifest = { ...compiled.manifest, main: "dist/Main.mjs" };
      await writeFile(join(staging, "plugin.yml"), stringify(manifest), { flag: "wx" });
      await writeFile(join(staging, manifest.main), compiled.output, { flag: "wx" });
      return await packPlugin(staging, destination);
    } finally {
      await rm(staging, { recursive: true, force: true });
    }
  }

  public static async extract(archive: string, directory: string): Promise<string> {
    const verified = await readArchive(archive);
    const destination = resolve(directory);
    // The target must not exist; never merge with an existing tree or follow archive symlinks.
    await mkdir(destination, { mode: 0o700 });
    try {
      for (const [path, bytes] of verified.entries) {
        checkArchivePath(path);
        const file = join(destination, path);
        await mkdir(dirname(file), { recursive: true, mode: 0o700 });
        await writeFile(file, bytes, { flag: "wx", mode: 0o600 });
      }
      return destination;
    } catch (error) {
      await rm(destination, { recursive: true, force: true });
      throw error;
    }
  }

  public static async inspect(archive: string) {
    const verified = await readArchive(archive);
    return {
      manifest: verified.manifest,
      sha256: verified.digest,
      files: [...verified.entries].map(([path, bytes]) => ({ path, bytes: bytes.length })),
    };
  }

  private async details(): Promise<Detail[]> {
    return statusSchema.parse(await this.status()).details;
  }

  private find(details: Detail[], name: string): Detail {
    const plugin = details.find((entry) => entry.name.toLowerCase() === name.toLowerCase());
    if (!plugin) {
      throw new Error("Unknown plugin");
    }
    return plugin;
  }

  public async permissions(name: string) {
    const plugin = this.find(await this.details(), name);
    return {
      name: plugin.name,
      state: plugin.state,
      declared: plugin.permissions,
      granted: plugin.grantedPermissions,
      denied: plugin.permissions.filter((value) => !plugin.grantedPermissions.includes(value)),
    };
  }

  public async checkPermission(name: string, capability: string) {
    const plugin = await this.permissions(name);
    return {
      name: plugin.name,
      capability,
      declared: plugin.declared.includes(capability),
      granted: plugin.granted.includes(capability),
    };
  }

  public async handlers(event?: string, name?: string) {
    const details = await this.details();
    const plugins = name === undefined ? details : [this.find(details, name)];
    const match = event?.toLowerCase() ?? "";
    return plugins.flatMap((plugin) =>
      plugin.events
        .filter((value) => value.toLowerCase().includes(match))
        .map((value) => ({ plugin: plugin.name, event: value })),
    );
  }
}
