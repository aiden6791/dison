import { isSnowflake, parseFetchedMessage, parseResourceSnapshot } from "@dison/protocol";
import type {
  ResourceKind,
  ResourceSnapshot,
  FetchedMessage,
  Params,
  MutationMethod,
} from "@dison/protocol";

import { normalizeMessage } from "../message/MessageBuilder.js";
import type { MessageInput } from "../message/MessageBuilder.js";
import { requestResource } from "../runtime/context.js";
import { PermissionSet } from "../permission/Permission.js";

async function mutate(method: MutationMethod, params: Params): Promise<void> {
  if ((await requestResource(method, params)) !== null) {
    throw new Error("Invalid mutation response");
  }
}

async function create(method: MutationMethod, params: Params): Promise<string> {
  const id = await requestResource(method, params);
  if (!isSnowflake(id)) {
    throw new Error("Invalid created resource ID");
  }
  return id;
}

/** Remote operations use the Core's discord.js client, not a second connection. */
export class DiscordAdapter {
  public readonly channels = {
    create: async (
      guildId: string,
      name: string,
      channelType: "text" | "voice" | "category" = "text",
    ): Promise<string> => create("channel.create", { id: guildId, name, channelType }),
    rename: async (channelId: string, name: string): Promise<void> =>
      mutate("channel.rename", { id: channelId, name }),
    delete: async (channelId: string): Promise<void> => mutate("channel.delete", { id: channelId }),
    move: async (channelId: string, categoryId: string | null): Promise<void> =>
      mutate("channel.move", { id: channelId, categoryId }),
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
    edit: async (channelId: string, messageId: string, content: MessageInput): Promise<void> =>
      mutate("message.edit", { id: messageId, channelId, content: normalizeMessage(content) }),
    delete: async (channelId: string, messageId: string): Promise<void> =>
      mutate("message.delete", { id: messageId, channelId }),
    react: async (channelId: string, messageId: string, emoji: string): Promise<void> =>
      mutate("message.react", { id: messageId, channelId, emoji }),
    unreact: async (channelId: string, messageId: string, emoji: string): Promise<void> =>
      mutate("message.unreact", { id: messageId, channelId, emoji }),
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

  public readonly roles = {
    create: async (guildId: string, name: string): Promise<string> =>
      create("role.create", { id: guildId, name }),
    rename: async (roleId: string, name: string): Promise<void> =>
      mutate("role.rename", { id: roleId, name }),
    delete: async (roleId: string): Promise<void> => mutate("role.delete", { id: roleId }),
  };

  public readonly members = {
    addRole: async (userId: string, roleId: string): Promise<void> =>
      mutate("member.addRole", { id: userId, roleId }),
    removeRole: async (userId: string, roleId: string): Promise<void> =>
      mutate("member.removeRole", { id: userId, roleId }),
    kick: async (userId: string): Promise<void> => mutate("member.kick", { id: userId }),
    ban: async (userId: string): Promise<void> => mutate("member.ban", { id: userId }),
    unban: async (userId: string): Promise<void> => mutate("member.unban", { id: userId }),
    timeout: async (userId: string, durationMs: number | null): Promise<void> =>
      mutate("member.timeout", { id: userId, durationMs }),
  };

  public readonly threads = {
    create: async (channelId: string, name: string): Promise<string> =>
      create("thread.create", { id: channelId, name }),
    archive: async (threadId: string, archived = true): Promise<void> =>
      mutate("thread.archive", { id: threadId, archived }),
    delete: async (threadId: string): Promise<void> => mutate("thread.delete", { id: threadId }),
  };

  public readonly permissions = {
    getChannel: async (channelId: string): Promise<PermissionSet> => {
      const value = await requestResource("permission.channel", { id: channelId });
      if (typeof value !== "string") {
        throw new Error("Invalid channel permission response");
      }
      return new PermissionSet(value);
    },
    setRole: async (roleId: string, permissions: bigint): Promise<void> =>
      mutate("permission.role", { id: roleId, permissions: permissions.toString() }),
  };

  public readonly webhooks = {
    create: async (channelId: string, name: string): Promise<string> =>
      create("webhook.create", { id: channelId, name }),
    delete: async (channelId: string, webhookId: string): Promise<void> =>
      mutate("webhook.delete", { id: webhookId, channelId }),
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
