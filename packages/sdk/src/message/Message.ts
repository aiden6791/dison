import type { ReplyPayload } from "@dison/protocol";

import type { MessageSnapshot } from "../MessageSnapshot.js";
import { User } from "../user/User.js";
import { normalizeMessage } from "./MessageBuilder.js";
import type { MessageInput } from "./MessageBuilder.js";

export { User } from "../user/User.js";

export class Message {
  public constructor(
    private readonly snapshot: MessageSnapshot,
    private readonly sendReply: (content: ReplyPayload) => Promise<void>,
  ) {}

  public getId(): string {
    return this.snapshot.id;
  }

  public getChannelId(): string {
    return this.snapshot.channelId;
  }

  public getGuildId(): string | null {
    return this.snapshot.guildId ?? null;
  }

  public getContent(): string {
    return this.snapshot.content;
  }

  public getAuthor(): User {
    return new User(
      this.snapshot.authorId,
      this.snapshot.authorBot ?? false,
      this.snapshot.authorUsername ?? null,
    );
  }

  public async reply(content: MessageInput): Promise<void> {
    await this.sendReply(normalizeMessage(content));
  }
}
