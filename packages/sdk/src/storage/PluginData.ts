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

  public async has(key: string): Promise<boolean> {
    return (await this.invoke("plugin.data.has", { namespace: this.namespace, key })) === true;
  }

  public async getAll(): Promise<Record<string, Json>> {
    const value = await this.invoke("plugin.data.all", { namespace: this.namespace });
    if (!value || typeof value !== "object" || Array.isArray(value)) {
      throw new Error("Invalid data response");
    }
    return { ...value };
  }

  public async getNested(path: string, fallback: Json = null): Promise<Json> {
    return this.invoke("plugin.data.nestedGet", {
      namespace: this.namespace,
      key: path,
      value: fallback,
    });
  }

  public async setNested(path: string, value: Json): Promise<void> {
    await this.invoke("plugin.data.nestedSet", { namespace: this.namespace, key: path, value });
  }

  public async removeNested(path: string): Promise<void> {
    await this.invoke("plugin.data.nestedDelete", { namespace: this.namespace, key: path });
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
