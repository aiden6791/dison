import { resolve } from "node:path";

import { Server } from "./Server.js";

async function main(): Promise<void> {
  const mock = process.argv.includes("--mock");
  const token = mock ? undefined : process.env.DISCORD_TOKEN;

  if (!mock && !token) {
    throw new Error("Set DISCORD_TOKEN or use --mock");
  }

  const server = new Server(resolve(process.cwd()), token ? [token] : [], token);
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

  const keepAlive = setInterval(() => {}, 1000);

  try {
    await server.start();

    if (!shutdownRequested) {
      await shutdown;
    }
  } finally {
    clearInterval(keepAlive);
    process.removeListener("SIGINT", requestShutdown);
    process.removeListener("SIGTERM", requestShutdown);
    await server.stop();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "DISON failed");
  process.exitCode = 1;
});
