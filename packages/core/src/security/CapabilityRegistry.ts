export class CapabilityRegistry {
  private readonly grants = new Map<string, ReadonlySet<string>>();

  public grant(generation: string, capabilities: readonly string[]): void {
    this.grants.set(generation, new Set(capabilities));
  }

  public list(generation: string): string[] {
    return [...(this.grants.get(generation) ?? [])].sort();
  }

  public require(generation: string, capability: string): void {
    if (!this.grants.get(generation)?.has(capability)) {
      throw new Error("Permission denied");
    }
  }

  public revoke(generation: string): void {
    this.grants.delete(generation);
  }
}
