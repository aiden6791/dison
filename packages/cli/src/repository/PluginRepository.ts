import { createHash, randomUUID } from "node:crypto";
import { link, lstat, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, extname, join, resolve } from "node:path";

import { z } from "zod";

import { readArchive } from "../plugin/archive.js";
import { MAX_ARCHIVE_BYTES } from "../plugin/zip.js";

const catalogSchema = z
  .object({
    format: z.literal(1),
    plugins: z
      .array(
        z
          .object({
            name: z.string().regex(/^[A-Za-z][A-Za-z0-9_-]{0,63}$/),
            version: z.string().regex(/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/),
            description: z.string().max(2048),
            url: z.string().max(2048),
            sha256: z.string().regex(/^[a-f0-9]{64}$/),
          })
          .strict(),
      )
      .max(256),
  })
  .strict();

type CatalogEntry = z.infer<typeof catalogSchema>["plugins"][number];

function httpsUrl(input: string): URL {
  const url = new URL(input);
  if (url.protocol !== "https:" || url.username || url.password || url.hash) {
    throw new Error("Catalog URLs must be HTTPS without credentials or fragments");
  }
  return url;
}

export class PluginRepository {
  private readonly entries: readonly CatalogEntry[];

  public constructor(
    catalog: unknown,
    private readonly fetcher: typeof fetch = fetch,
  ) {
    const { plugins } = catalogSchema.parse(catalog);
    const keys = new Set<string>();
    for (const item of plugins) {
      httpsUrl(item.url);
      const key = item.name.toLowerCase() + "@" + item.version;
      if (keys.has(key)) {
        throw new Error("Duplicate repository version");
      }
      keys.add(key);
    }
    this.entries = plugins;
  }

  public static async open(path: string): Promise<PluginRepository> {
    const file = await lstat(path);
    if (!file.isFile() || file.size > 262144) {
      throw new Error("Invalid catalog file");
    }
    const text = await readFile(path, "utf8");
    if (Buffer.byteLength(text) > 262144) {
      throw new Error("Catalog too large");
    }
    return new PluginRepository(JSON.parse(text));
  }

  public search(query = ""): CatalogEntry[] {
    const term = query.toLowerCase();
    return this.entries
      .filter((item) => (item.name + " " + item.description).toLowerCase().includes(term))
      .map((item) => ({ ...item }));
  }

  public async download(name: string, version: string, output: string): Promise<string> {
    const item = this.entries.find(
      (entry) => entry.name.toLowerCase() === name.toLowerCase() && entry.version === version,
    );
    if (!item) {
      throw new Error("Unknown exact plugin version");
    }
    const destination = resolve(output);
    if (extname(destination) !== ".dison") {
      throw new Error("Output must have .dison extension");
    }
    const response = await this.fetcher(httpsUrl(item.url), {
      redirect: "error",
      signal: AbortSignal.timeout(30000),
    });
    if (!response.ok || !response.body) {
      throw new Error("Download unavailable");
    }
    const reader = response.body.getReader();
    const chunks: Uint8Array[] = [];
    let length = 0;
    try {
      for (;;) {
        const part = await reader.read();
        if (part.done) {
          break;
        }
        length += part.value.length;
        if (length > MAX_ARCHIVE_BYTES) {
          throw new Error("Download exceeds archive limit");
        }
        chunks.push(part.value);
      }
    } finally {
      await reader.cancel().catch(() => {});
      reader.releaseLock();
    }
    const bytes = Buffer.concat(chunks);
    if (createHash("sha256").update(bytes).digest("hex") !== item.sha256) {
      throw new Error("Catalog SHA-256 mismatch");
    }
    const temporary = join(dirname(destination), ".dison-download-" + randomUUID() + ".dison");
    try {
      await writeFile(temporary, bytes, { flag: "wx", mode: 0o600 });
      const archive = await readArchive(temporary);
      if (archive.manifest.name !== item.name || archive.manifest.version !== version) {
        throw new Error("Catalog manifest mismatch");
      }
      await link(temporary, destination);
      return destination;
    } finally {
      await rm(temporary, { force: true });
    }
  }
}
