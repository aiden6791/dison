import { isSnowflake } from "@dison/protocol";
import type { Json, Params } from "@dison/protocol";

import { normalizeMessage } from "../message/MessageBuilder.js";
import type { MessageInput } from "../message/MessageBuilder.js";

export class BackgroundMessenger {
  public constructor(private readonly invoke: (method: string, params: Params) => Promise<Json>) {}

  public async send(guildId: string, channelId: string, content: MessageInput): Promise<string> {
    if (!isSnowflake(guildId) || !isSnowflake(channelId)) {
      throw new Error("Invalid background destination");
    }
    const id = await this.invoke("plugin.background.send", {
      guildId,
      channelId,
      content: normalizeMessage(content),
    });
    if (!isSnowflake(id)) {
      throw new Error("Invalid background message ID");
    }
    return id;
  }
}
