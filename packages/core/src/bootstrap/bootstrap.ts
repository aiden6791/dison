import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";

import { defaultFiles, directories } from "./defaults.js";

export { directories } from "./defaults.js";

/** Initialize the operating directory without replacing user files. */
export async function bootstrap(root: string): Promise<void> {
  await mkdir(root, { recursive: true });

  for (const name of directories) {
    await mkdir(resolve(root, name), { recursive: true });
  }

  for (const [name, content] of Object.entries(defaultFiles)) {
    try {
      await writeFile(resolve(root, name), content, {
        flag: "wx",
        mode: name === ".env" ? 0o600 : 0o644,
      });
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "EEXIST") {
        throw error;
      }
    }
  }
}
