import { spawn } from "node:child_process";
import { dirname, join } from "node:path";

import { resolveCore } from "./resolveCore.js";

export async function startCore(root: string, mock: boolean): Promise<void> {
  const entry = resolveCore(root);
  const child = spawn(
    process.execPath,
    [join(dirname(entry), "main.js"), ...(mock ? ["--mock"] : [])],
    {
      cwd: root,
      stdio: "inherit",
      env: process.env,
    },
  );

  const interrupt = (): void => {
    child.kill("SIGINT");
  };
  const terminate = (): void => {
    child.kill("SIGTERM");
  };

  const hangup = (): void => {
    child.kill("SIGHUP");
  };

  process.on("SIGINT", interrupt);
  process.on("SIGTERM", terminate);
  process.on("SIGHUP", hangup);

  try {
    await new Promise<void>((resolve, reject) => {
      child.once("error", reject);
      child.once("close", (code, signal) => {
        if (code === 0) {
          resolve();
        } else {
          reject(new Error(`Core exited: ${code ?? signal}`));
        }
      });
    });
  } finally {
    process.off("SIGINT", interrupt);
    process.off("SIGTERM", terminate);
    process.off("SIGHUP", hangup);
  }
}
