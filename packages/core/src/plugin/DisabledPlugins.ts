import { randomUUID } from "node:crypto";
import { lstat, readFile, rename, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";

export function pluginKey(name: string): string {
  if (!/^[A-Za-z][A-Za-z0-9_-]{0,63}$/.test(name)) {
    throw new Error("Invalid plugin name");
  }
  return name.toLowerCase();
}

export class DisabledPlugins {
  private readonly file: string;

  public constructor(root: string) {
    this.file = join(root, "runtime", "disabled-plugins.json");
  }

  public async read(): Promise<Set<string>> {
    try {
      const info = await lstat(this.file);
      if (!info.isFile() || info.size > 65536) {
        throw new Error("Invalid disabled plugin policy");
      }
      const values: unknown = JSON.parse(await readFile(this.file, "utf8"));
      if (
        !Array.isArray(values) ||
        values.length > 1024 ||
        !values.every((name) => typeof name === "string" && pluginKey(name) === name) ||
        new Set(values).size !== values.length
      ) {
        throw new Error("Invalid disabled plugin policy");
      }
      return new Set(values);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") {
        return new Set();
      }
      throw error;
    }
  }

  public async write(names: ReadonlySet<string>): Promise<void> {
    if (names.size > 1024) {
      throw new Error("Disabled plugin policy limit");
    }
    const temporary = this.file + "." + randomUUID();
    try {
      await writeFile(temporary, JSON.stringify([...names].sort()) + "\n", {
        flag: "wx",
        mode: 0o600,
      });
      await rename(temporary, this.file);
    } finally {
      await rm(temporary, { force: true });
    }
  }
}
