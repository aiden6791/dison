export interface ResourceOwner {
  readonly name: string;
  readonly generation: string;
}

interface Registration<T> {
  readonly owner: ResourceOwner;
  readonly value: T;
}

export class ResourceRegistry<T> {
  private readonly entries = new Map<string, Registration<T>>();

  public register(owner: ResourceOwner, key: string, value: T): void {
    if (this.entries.has(key)) {
      throw new Error(`Resource already registered: ${key}`);
    }

    this.entries.set(key, { owner, value });
  }

  public get(key: string): Registration<T> | undefined {
    return this.entries.get(key);
  }

  public values(): Registration<T>[] {
    return Array.from(this.entries.values());
  }

  public revoke(owner: ResourceOwner): void {
    for (const [key, entry] of this.entries) {
      if (entry.owner.generation === owner.generation) {
        this.entries.delete(key);
      }
    }
  }
}
