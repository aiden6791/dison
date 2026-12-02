import { resolve } from "node:path";

import { Server } from "./Server.js";

async function main(): Promise<void> {
  const server = new Server(resolve(process.cwd()), [
    process.env.DISCORD_TOKEN ?? "",
  ]);

  await server.start();

  // Foundation smoke entry point: no gateway or worker is started.
  await server.stop();
}

main().catch(() => {
  console.error(
    "DISON initialization failed. Check configuration and runtime lock.",
  );

  process.exitCode = 1;
});
