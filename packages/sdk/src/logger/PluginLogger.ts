import type { Json, Params } from "@dison/protocol";

export class PluginLogger {
  public constructor(private readonly invoke: (method: string, params: Params) => Promise<Json>) {}

  public async info(message: string): Promise<void> {
    await this.invoke("plugin.log", { level: "info", message });
  }

  public async warn(message: string): Promise<void> {
    await this.invoke("plugin.log", { level: "warn", message });
  }

  public async error(message: string): Promise<void> {
    await this.invoke("plugin.log", { level: "error", message });
  }
}
