import type { MessageSnapshot } from "../MessageSnapshot.js";

export class User {
  public constructor(
    private readonly id: string,
    private readonly bot: boolean,
  ) {}

  public getId(): string {
    return this.id;
  }

  public isBot(): boolean {
    return this.bot;
  }
}

export class Message {
  public constructor(
    private readonly snapshot: MessageSnapshot,
    private readonly sendReply: (content: string) => Promise<void>,
  ) {}

  public getId(): string {
    return this.snapshot.id;
  }

  public getChannelId(): string {
    return this.snapshot.channelId;
  }

  public getContent(): string {
    return this.snapshot.content;
  }

  public getAuthor(): User {
    return new User(this.snapshot.authorId, this.snapshot.authorBot ?? false);
  }

  public async reply(content: string): Promise<void> {
    if (typeof content !== "string" || !content.trim() || content.length > 2000) {
      throw new Error("Invalid message reply");
    }

    await this.sendReply(content);
  }
}
