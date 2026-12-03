import type { Json, Params } from "@dison/protocol";
import type { PluginData } from "./PluginData.js";

export class PluginResources {
  public constructor(
    private readonly invoke: (method: string, params: Params) => Promise<Json>,
    private readonly data: PluginData,
  ) {}

  public async readText(path: string): Promise<string> {
    const value = await this.invoke("plugin.resource.read", { path });
    if (typeof value !== "string") {
      throw new Error("Invalid resource response");
    }
    return value;
  }

  public async saveDefault(path: string, key: string): Promise<Json> {
    return this.data.setDefault(key, await this.readText(path));
  }
}
