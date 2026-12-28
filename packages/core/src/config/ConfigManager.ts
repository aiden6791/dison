import { readFile } from "node:fs/promises";
import { resolve } from "node:path";

import { YAMLParseError, parse } from "yaml";

import { StartupError, describeError } from "../runtime/errors.js";
import { configSchema } from "./schema.js";
import type { CoreConfig } from "./schema.js";

export type { CoreConfig } from "./schema.js";

export class ConfigManager {
  public constructor(private readonly root: string) {}

  public async load(): Promise<CoreConfig> {
    const source = await readFile(resolve(this.root, "dison.yml"), "utf8");

    try {
      return configSchema.parse(parse(source, { maxAliasCount: 0 }));
    } catch (error) {
      // YAML messages quote the source, which could contain a misplaced token.
      const reason =
        error instanceof YAMLParseError
          ? `YAML syntax error at line ${error.linePos?.[0].line ?? "?"} (${error.code})`
          : describeError(error);
      throw new StartupError("Invalid dison.yml configuration: " + reason);
    }
  }
}
