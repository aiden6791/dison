import { readFile, realpath, stat } from "node:fs/promises";
import { extname, isAbsolute, relative, resolve } from "node:path";

import { parse } from "yaml";
import { z } from "zod";

const schema = z.object({
  name: z.string().regex(/^[A-Za-z][A-Za-z0-9_-]{0,63}$/),
  version: z.string().regex(/^\d+\.\d+\.\d+$/),
  api: z.literal("1"),
  main: z.string().min(1),
  depend: z.array(z.string()).max(0).optional(),
  softdepend: z.array(z.string()).max(0).optional(),
  permissions: z.array(z.literal("discord.message.reply")).max(1).optional(),
});

export type Manifest = z.infer<typeof schema>;

export async function readManifest(root: string): Promise<Manifest> {
  const file = resolve(root, "plugin.yml");

  if ((await stat(file)).size > 65536) {
    throw new Error("Manifest too large");
  }

  const manifest = schema.parse(parse(await readFile(file, "utf8"), { maxAliasCount: 0 }));

  if (
    isAbsolute(manifest.main) ||
    extname(manifest.main) !== ".mjs" ||
    manifest.main.split(/[\\/]/).includes("..")
  ) {
    throw new Error("Invalid compiled entry point");
  }

  return manifest;
}

export async function validatePlugin(root: string): Promise<Manifest> {
  const manifest = await readManifest(root);
  const directory = await realpath(root);
  const entry = await realpath(resolve(directory, manifest.main));
  const location = relative(directory, entry);

  if (
    !location ||
    location === ".." ||
    location.startsWith("../") ||
    location.startsWith("..\\") ||
    isAbsolute(location) ||
    !(await stat(entry)).isFile()
  ) {
    throw new Error("Entry point escapes plugin directory or is not a file");
  }

  return manifest;
}
