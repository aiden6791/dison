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

  public async saveResource(path: string, destination = path): Promise<boolean> {
    const result = await this.invoke("plugin.resource.save", { path, destination });
    if (typeof result !== "boolean") {
      throw new Error("Invalid resource save response");
    }
    return result;
  }

  public async saveDefault(path: string, key: string): Promise<Json> {
    return this.data.setDefault(key, await this.readText(path));
  }
}
