import { resolve } from "node:path";

import { Server } from "./Server.js";

async function main(): Promise<void> {
  if (!process.argv.includes("--mock")) {
    throw new Error("Discord gateway is not implemented; use --mock");
  }

  const server = new Server(resolve(process.cwd()));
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
