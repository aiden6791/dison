import type { GuildSnapshot } from "@dison/protocol";

export class Guild {
  public constructor(private readonly snapshot: GuildSnapshot) {}

  public getId(): string {
    return this.snapshot.id;
  }

  public getName(): string {
    return this.snapshot.name;
  }
}
