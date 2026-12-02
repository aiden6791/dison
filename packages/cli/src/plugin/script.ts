import { createHash } from "node:crypto";
import { lstat, readFile } from "node:fs/promises";
import { basename, dirname, extname, resolve } from "node:path";

import { build, version as compilerVersion } from "esbuild";

import { parseManifest } from "./manifest.js";
import type { Manifest } from "./manifest.js";

const MAX_SOURCE_BYTES = 1024 * 1024;
const MAX_OUTPUT_BYTES = 8 * 1024 * 1024;
const MAX_DOCBLOCK_LENGTH = 16384;
const singletonTags = new Set(["name", "version", "api", "author", "description"]);
const repeatableTags = new Map([
  ["depend", "depend"],
  ["softdepend", "softdepend"],
  ["permission", "permissions"],
]);

export interface CompiledScript {
  readonly manifest: Manifest;
  readonly output: Uint8Array;
  readonly digest: string;
}

export function isScriptFile(path: string): boolean {
  return [".ts", ".js", ".mjs"].includes(extname(path));
}

export function parseDocBlock(source: string): Manifest {
  const header = /^\s*\/\*\*([\s\S]*?)\*\//.exec(source);

  if (!header || header[0].length > MAX_DOCBLOCK_LENGTH) {
    throw new Error("Missing or oversized leading plugin DocBlock");
  }

  const fields: Record<string, string | string[]> = { main: "Main.mjs" };

  for (const raw of (header[1] ?? "").split(/\r?\n/)) {
    const line = raw
      .trim()
      .replace(/^\*\s?/, "")
      .trim();

    if (!line.startsWith("@")) {
      continue;
    }

    const match = /^@([a-z]+)\s+(.+)$/.exec(line);
    const tag = match?.[1];
    const value = match?.[2]?.trim();

    if (!tag || !value) {
      throw new Error("Malformed plugin DocBlock tag");
    }

    if (singletonTags.has(tag)) {
      if (Object.hasOwn(fields, tag)) {
        throw new Error("Duplicate plugin DocBlock tag");
      }

      fields[tag] = value;
      continue;
    }

    const key = repeatableTags.get(tag);
    if (!key) {
      throw new Error("Unknown plugin DocBlock tag");
    }

    const previous = fields[key];
    fields[key] = [...(Array.isArray(previous) ? previous : []), value];
  }

  return parseManifest(fields);
}

export async function compileScript(path: string): Promise<CompiledScript> {
  const file = resolve(path);
  const info = await lstat(file);

  if (!isScriptFile(file) || !info.isFile() || info.size > MAX_SOURCE_BYTES) {
    throw new Error("Invalid script file or source exceeds 1 MiB");
  }

  const source = await readFile(file, "utf8");
  if (Buffer.byteLength(source) > MAX_SOURCE_BYTES) {
    throw new Error("Script source exceeds 1 MiB");
  }

  const manifest = parseDocBlock(source);
  const directory = dirname(file);
  const result = await build({
    stdin: {
      contents: source,
      sourcefile: basename(file),
      resolveDir: directory,
      loader: extname(file) === ".ts" ? "ts" : "js",
    },
    absWorkingDir: directory,
    bundle: true,
    write: false,
    outfile: resolve(directory, "Main.mjs"),
    platform: "node",
    target: "node22",
    format: "esm",
    external: ["@dison/sdk", "discord.js"],
    tsconfigRaw: { compilerOptions: { experimentalDecorators: false } },
    legalComments: "eof",
    logLevel: "silent",
  });

  const output = result.outputFiles?.[0]?.contents;

  if (result.outputFiles?.length !== 1 || !output || output.length > MAX_OUTPUT_BYTES) {
    throw new Error("Invalid compiled script output or output exceeds 8 MiB");
  }

  // The initial packages use lockstep versions. The compiled bytes include bundled dependencies.
  const metadata = JSON.parse(
    await readFile(new URL("../../package.json", import.meta.url), "utf8"),
  );
  const digest = createHash("sha256")
    .update(
      JSON.stringify([1, compilerVersion, metadata.version, manifest.api, "node22", "standard"]),
    )
    .update("\0")
    .update(source)
    .update("\0")
    .update(output)
    .digest("hex");

  return { manifest, output, digest };
}
