import type { Json, Params } from "@dison/protocol";

type Invoke = (method: string, params: Params) => Promise<Json>;

export class PluginData {
  public constructor(
    private readonly invoke: Invoke,
    private readonly namespace: "config" | "data",
  ) {}

  public async get(key: string): Promise<Json> {
    return this.invoke("plugin.data.get", { namespace: this.namespace, key });
  }

  public async set(key: string, value: Json): Promise<void> {
    await this.invoke("plugin.data.set", { namespace: this.namespace, key, value });
  }

  public async delete(key: string): Promise<void> {
    await this.invoke("plugin.data.delete", { namespace: this.namespace, key });
  }

  public async setDefault(key: string, value: Json): Promise<Json> {
    return this.invoke("plugin.data.default", { namespace: this.namespace, key, value });
  }
}

export class Config extends PluginData {
  public constructor(invoke: Invoke) {
    super(invoke, "config");
  }
}
