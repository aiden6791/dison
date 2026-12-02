import type { ActionSnapshot } from "@dison/protocol";

export class ActionContext {
  public constructor(
    private readonly snapshot: ActionSnapshot,
    private readonly sendReply: (content: string) => Promise<void>,
  ) {}

  public getKind(): ActionSnapshot["kind"] {
    return this.snapshot.kind;
  }

  public getName(): string {
    return this.snapshot.name;
  }

  public getUserId(): string {
    return this.snapshot.userId;
  }

  public getChannelId(): string {
    return this.snapshot.channelId;
  }

  public getGuildId(): string | null {
    return this.snapshot.guildId;
  }

  public getArgs(): readonly string[] {
    return [...this.snapshot.args];
  }

  public getValues(): readonly string[] {
    return [...this.snapshot.values];
  }

  public getField(id: string): string | null {
    return Object.hasOwn(this.snapshot.fields, id) ? (this.snapshot.fields[id] ?? null) : null;
  }

  public async reply(content: string): Promise<void> {
    if (typeof content !== "string" || !content.trim() || content.length > 2000) {
      throw new Error("Invalid action reply");
    }
    await this.sendReply(content);
  }
}
