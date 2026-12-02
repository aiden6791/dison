import { isSnowflake } from "@dison/protocol";
import type { ChannelSnapshot } from "@dison/protocol";

import { normalizeMessage } from "../message/MessageBuilder.js";
import type { MessageInput } from "../message/MessageBuilder.js";
import { requestResource } from "../runtime/context.js";

export class Channel {
  public constructor(private readonly snapshot: ChannelSnapshot) {}

  public getId(): string {
    return this.snapshot.id;
  }

  public getName(): string {
    return this.snapshot.name;
  }

  public getGuildId(): string {
    return this.snapshot.guildId;
  }

  public getType(): ChannelSnapshot["channelType"] {
    return this.snapshot.channelType;
  }
}

export class TextChannel extends Channel {
  public async sendMessage(content: MessageInput): Promise<string> {
    const result = await requestResource("channel.send", {
      id: this.getId(),
      content: normalizeMessage(content),
    });
    if (!isSnowflake(result)) {
      throw new Error("Invalid sent message ID");
    }
    return result;
  }
}
