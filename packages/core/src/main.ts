import { resolve } from "node:path";
import { loadEnvFile } from "node:process";

import { Server } from "./Server.js";
import { bootstrap } from "./bootstrap/bootstrap.js";
import { ControlServer } from "./control/ControlServer.js";

async function main(): Promise<void> {
  const root = resolve(process.cwd());
  await bootstrap(root);
  loadEnvFile(resolve(root, ".env"));

  const mock = process.argv.includes("--mock");
  const token = mock ? undefined : process.env.DISCORD_TOKEN;

  if (!mock && !token) {
    throw new Error("Set DISCORD_TOKEN or use --mock");
  }

  const server = new Server(root, token ? [token] : [], token);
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
    error instanceof Error && error.message === "Set DISCORD_TOKEN or use --mock"
      ? error.message
      : "DISON startup or shutdown failed. Check configuration and logs.",
  );
  process.exitCode = 1;
});
