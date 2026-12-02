import { mkdir, realpath, rename, rm } from "node:fs/promises";
import { dirname, isAbsolute, relative, resolve } from "node:path";
import { randomUUID } from "node:crypto";

import { build } from "esbuild";

import { readManifest, validatePlugin } from "./manifest.js";

export async function buildPlugin(root: string): Promise<string> {
  const directory = await realpath(root);
  const manifest = await readManifest(directory);
  const output = resolve(directory, manifest.main);
  const source = await realpath(resolve(directory, "src/Main.ts"));

  for (const candidate of [source, output]) {
    const location = relative(directory, candidate);
    if (
      !location ||
      location === ".." ||
      location.startsWith("../") ||
      location.startsWith("..\\") ||
      isAbsolute(location)
    ) {
      throw new Error("Build path escapes plugin directory");
    }
  }

  await mkdir(dirname(output), { recursive: true });
  const outputDirectory = await realpath(dirname(output));
  const outputLocation = relative(directory, outputDirectory);
  if (
    outputLocation === ".." ||
    outputLocation.startsWith("../") ||
    outputLocation.startsWith("..\\") ||
    isAbsolute(outputLocation)
  ) {
    throw new Error("Output directory escapes plugin root");
  }

  const temporary = resolve(outputDirectory, `.dison-${randomUUID()}.mjs`);

  try {
    await build({
      entryPoints: [source],
      absWorkingDir: directory,
      bundle: true,
      platform: "node",
      target: "node22",
      format: "esm",
      external: ["@dison/sdk", "discord.js"],
      outfile: temporary,
      logLevel: "silent",
    });

    await rename(temporary, output);
    await validatePlugin(directory);
    return output;
  } finally {
    await rm(temporary, { force: true });
  }
}
