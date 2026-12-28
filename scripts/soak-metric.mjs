import { setTimeout as delay } from "node:timers/promises";

export async function waitForMetric(read, previousPid) {
  const deadline = Date.now() + 5000;
  while (Date.now() < deadline) {
    try {
      const current = await read();
      if (current.pid !== previousPid) {
        return current;
      }
    } catch (error) {
      if (error.code !== "ENOENT") {
        throw error;
      }
    }
    await delay(50);
  }
  throw new Error("Worker did not produce metrics");
}
