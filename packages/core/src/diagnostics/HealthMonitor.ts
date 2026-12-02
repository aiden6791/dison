import { cpuUsage, memoryUsage, uptime } from "node:process";

export class HealthMonitor {
  public snapshot(state: string, plugins: ReadonlyMap<string, string>) {
    return {
      state,
      uptimeSeconds: uptime(),
      memory: memoryUsage(),
      cpu: cpuUsage(),
      plugins: Object.fromEntries(plugins),
    };
  }
}
