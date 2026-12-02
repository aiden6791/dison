/** Typed, generation-local service registry. No cross-worker RPC is implied. */
export class ServiceManager {
  private readonly providers = new Map<string, object>();

  public register<T extends object>(name: string, provider: T): void {
    if (
      !/^[A-Za-z][A-Za-z0-9_.-]{0,63}$/.test(name) ||
      this.providers.has(name) ||
      this.providers.size >= 64
    ) {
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

  /** @internal */
  public clear(): void {
    this.providers.clear();
  }
}
