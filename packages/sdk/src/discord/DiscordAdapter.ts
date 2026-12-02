import { isSnowflake, parseFetchedMessage, parseResourceSnapshot } from "@dison/protocol";
import type { ResourceKind, ResourceSnapshot, FetchedMessage } from "@dison/protocol";

import { normalizeMessage } from "../message/MessageBuilder.js";
import type { MessageInput } from "../message/MessageBuilder.js";
import { requestResource } from "../runtime/context.js";

/** Remote operations use the Core's discord.js client, not a second connection. */
export class DiscordAdapter {
  public readonly channels = {
    send: async (channelId: string, content: MessageInput): Promise<string> => {
      if (!isSnowflake(channelId)) {
        throw new Error("Invalid channel ID");
      }
      const result = await requestResource("channel.send", {
        id: channelId,
        content: normalizeMessage(content),
      });
      if (!isSnowflake(result)) {
        throw new Error("Invalid sent message ID");
      }
      return result;
    },
  };

  public readonly messages = {
    fetch: async (channelId: string, messageId: string): Promise<FetchedMessage | null> => {
      if (!isSnowflake(channelId) || !isSnowflake(messageId)) {
        throw new Error("Invalid message or channel ID");
      }
      const result = await requestResource("message.fetch", { channelId, id: messageId });
      if (result === null) {
        return null;
      }
      const message = parseFetchedMessage(result);
      if (message.channelId !== channelId || message.id !== messageId) {
        throw new Error("Message response mismatch");
      }
      return message;
    },
  };

  public async getResource(kind: ResourceKind, id: string): Promise<ResourceSnapshot | null> {
    if (!isSnowflake(id)) {
      throw new Error("Invalid resource ID");
    }
    const result = await requestResource("resource.get", { kind, id });
    if (result === null) {
      return null;
    }
    const snapshot = parseResourceSnapshot(result);
    if (snapshot.kind !== kind || snapshot.id !== id) {
      throw new Error("Resource response mismatch");
    }
    return snapshot;
  }
}
