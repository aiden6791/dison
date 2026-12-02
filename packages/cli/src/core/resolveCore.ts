import { existsSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

export function resolveCore(root: string): string {
  const require = createRequire(resolve(root, "package.json"));

  try {
    return require.resolve("@dison/core");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "MODULE_NOT_FOUND") {
      throw error;
    }
  }

  // Source workspace only; installed applications resolve their own Core.
  const workspaceEntry = fileURLToPath(
    new URL("../../../core/dist/index.js", import.meta.url),
  );

  if (existsSync(workspaceEntry)) {
    return workspaceEntry;
  }

  throw new Error("Core not found. Install @dison/core in the operating directory.");
}
