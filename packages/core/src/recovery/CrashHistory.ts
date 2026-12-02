export class CrashHistory {
  private readonly failures = new Map<string, number[]>();

  public constructor(
    private readonly limit: number,
    private readonly windowMs: number,
  ) {}

  public record(name: string, now = Date.now()): boolean {
    const recent = (this.failures.get(name) ?? [])
      .filter((time) => now - time < this.windowMs);

    recent.push(now);
    this.failures.set(name, recent);

    return recent.length > this.limit;
  }

  public reset(name: string): void {
    this.failures.delete(name);
  }
}
