import { readFile } from "node:fs/promises";
import { resolve } from "node:path";

import { parse } from "yaml";

import { configSchema } from "./schema.js";
import type { CoreConfig } from "./schema.js";

export type { CoreConfig } from "./schema.js";

export class ConfigManager {
  public constructor(private readonly root: string) {}

  public async load(): Promise<CoreConfig> {
    const source = await readFile(resolve(this.root, "dison.yml"), "utf8");

    try {
      return configSchema.parse(parse(source, { maxAliasCount: 0 }));
    } catch {
      throw new Error("Invalid dison.yml configuration");
    }
  }
}
