import { resolve } from "node:path";
import { loadEnvFile } from "node:process";

import { Server } from "./Server.js";
import { bootstrap } from "./bootstrap/bootstrap.js";
import { ControlServer } from "./control/ControlServer.js";
import { StartupError } from "./runtime/errors.js";

async function main(): Promise<void> {
  const root = resolve(process.cwd());
  await bootstrap(root);
  loadEnvFile(resolve(root, ".env"));

  const mock = process.argv.includes("--mock");
  const token = mock ? undefined : process.env.DISCORD_TOKEN?.trim();
  const pluginTokens: Record<string, string> = {};
  for (const [name, value] of Object.entries(mock ? {} : process.env)) {
    const plugin = /^DISCORD_TOKEN_([A-Z][A-Z0-9_]*)$/i.exec(name)?.[1];
    if (plugin && value?.trim()) {
      pluginTokens[plugin] = value.trim();
    }
  }

  if (!mock && !token && Object.keys(pluginTokens).length === 0) {
    throw new StartupError("No bot token; set DISCORD_TOKEN in .env or use --mock");
  }

  const server = new Server(root, [], token, pluginTokens);
  let shutdownRequested = false;
  let finish: () => void = () => {};

  const shutdown = new Promise<void>((resolve) => {
    finish = resolve;
  });

  const requestShutdown = (): void => {
    shutdownRequested = true;
    finish();
  };

  process.once("SIGINT", requestShutdown);
  process.once("SIGTERM", requestShutdown);
  process.once("SIGHUP", requestShutdown);

  const control = new ControlServer(root, server, requestShutdown);
  const keepAlive = setInterval(() => {}, 1000);

  try {
    await server.start();

    if (!shutdownRequested) {
      await control.start();
      await shutdown;
    }
  } finally {
    clearInterval(keepAlive);
    process.removeListener("SIGINT", requestShutdown);
    process.removeListener("SIGTERM", requestShutdown);
    process.removeListener("SIGHUP", requestShutdown);
    try {
      await control.close();
    } finally {
      await server.stop();
    }
  }
}

main().catch((error: unknown) => {
  // Do not print dependency errors that could contain credentials.
  console.error(
    error instanceof StartupError
      ? error.message
      : "DISON startup or shutdown failed. See the last lines of logs/core.log.",
  );
  process.exitCode = 1;
});
