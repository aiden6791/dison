import { lstat, readFile, realpath, stat } from "node:fs/promises";
import { extname, isAbsolute, relative, resolve } from "node:path";

import { parse } from "yaml";
import { z } from "zod";

const MAX_MANIFEST_BYTES = 65536;

const pluginName = z.string().regex(/^[A-Za-z][A-Za-z0-9_-]{0,63}$/);
const dependencies = z.array(pluginName).max(32).optional();

const schema = z.object({
  name: pluginName,
  version: z.string().regex(/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/),
  api: z.literal("1"),
  main: z.string().min(1),
  author: z.string().max(256).optional(),
  description: z.string().max(2048).optional(),
  depend: dependencies,
  softdepend: dependencies,
  permissions: z
    .array(
      z.enum([
        "discord.message.reply",
        "discord.interaction.reply",
        "discord.resource.read",
        "discord.channel.send",
        "discord.background.send",
        "discord.message.read",
        "discord.message.manage",
        "discord.message.react",
        "discord.channel.manage",
        "discord.role.manage",
        "discord.member.manage",
        "discord.webhook.manage",
        "discord.voice.play",
      ]),
    )
    .max(13)
    .optional(),
});

export type Manifest = z.infer<typeof schema>;

export function parseManifest(input: unknown): Manifest {
  const manifest = schema.parse(input);

  if (
    isAbsolute(manifest.main) ||
    /^[A-Za-z]:/.test(manifest.main) ||
    manifest.main.includes("\\") ||
    manifest.main.includes("\0") ||
    extname(manifest.main) !== ".mjs" ||
    manifest.main.split("/").some((part) => !part || part === "." || part === "..")
  ) {
    throw new Error("Invalid compiled entry point");
  }

  const names = [...(manifest.depend ?? []), ...(manifest.softdepend ?? [])].map((name) =>
    name.toLowerCase(),
  );
  if (new Set(names).size !== names.length || names.includes(manifest.name.toLowerCase())) {
    throw new Error("Duplicate or self dependency");
  }

  return manifest;
}

export async function readManifest(root: string): Promise<Manifest> {
  const file = resolve(root, "plugin.yml");
  const info = await lstat(file);

  if (!info.isFile() || info.size > MAX_MANIFEST_BYTES) {
    throw new Error("Manifest must be a regular file of at most 64 KiB");
  }

  const source = await readFile(file, "utf8");
  if (Buffer.byteLength(source) > MAX_MANIFEST_BYTES) {
    throw new Error("Manifest too large");
  }

  return parseManifest(parse(source, { maxAliasCount: 0 }));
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
