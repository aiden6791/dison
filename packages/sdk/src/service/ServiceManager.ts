import type { Json } from "@dison/protocol";

import { requestResource } from "../runtime/context.js";

export type ServiceHandler = (method: string, input: Json) => Json | Promise<Json>;
const serviceName = /^[A-Za-z][A-Za-z0-9_.-]{0,63}$/;

export class ServiceManager {
  private readonly providers = new Map<string, object>();
  private readonly remote = new Map<string, ServiceHandler>();
  private accepting = false;

  public register<T extends object>(name: string, provider: T): void {
    if (!serviceName.test(name) || this.providers.has(name) || this.providers.size >= 64) {
      throw new Error("Invalid or duplicate service");
    }
    this.providers.set(name, provider);
  }

  public get<T extends object>(name: string): T | null {
    return (this.providers.get(name) as T | undefined) ?? null;
  }

  public unregister(name: string): boolean {
    return this.providers.delete(name);
  }

  public provide(name: string, handler: ServiceHandler): void {
    if (
      !this.accepting ||
      !serviceName.test(name) ||
      typeof handler !== "function" ||
      this.remote.has(name) ||
      this.remote.size >= 32
    ) {
      throw new Error("Invalid or duplicate remote service");
    }
    this.remote.set(name, handler);
  }

  public async call(
    plugin: string,
    name: string,
    method: string,
    input: Json = null,
  ): Promise<Json> {
    if (
      !/^[A-Za-z][A-Za-z0-9_-]{0,63}$/.test(plugin) ||
      !serviceName.test(name) ||
      !serviceName.test(method)
    ) {
      throw new Error("Invalid service request");
    }
    return requestResource("service.call", { plugin, name, method, input });
  }

  /** @internal */
  public beginRegistration(): void {
    this.accepting = true;
  }

  /** @internal */
  public endRegistration(): void {
    this.accepting = false;
  }

  /** @internal */
  public definitions(): string[] {
    return [...this.remote.keys()];
  }

  /** @internal */
  public async invoke(name: string, method: string, input: Json): Promise<Json> {
    const handler = this.remote.get(name);
    if (!handler) {
      throw new Error("Unknown service");
    }
    return handler(method, input);
  }

  /** @internal */
  public clear(): void {
    this.accepting = false;
    this.providers.clear();
    this.remote.clear();
  }
}
