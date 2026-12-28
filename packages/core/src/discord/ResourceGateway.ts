import { ChannelType, PermissionFlagsBits } from "discord.js";
import type { Client } from "discord.js";

import { ErrorCode, RpcError, isMutationMethod } from "@dison/protocol";
import type { Json, ReplyPayload, ResourceOperation, MutationOperation } from "@dison/protocol";

import { executeMutation } from "./MutationGateway.js";
import { VoicePlayer } from "./VoicePlayer.js";

export type ResourceContext = { guildId: string | null; userId: string };

export interface ResourceGateway {
  execute(operation: ResourceOperation, context: ResourceContext): Promise<Json>;
  sendBackground?(guildId: string, channelId: string, content: ReplyPayload): Promise<string>;
  readonly voice?: Pick<VoicePlayer, "play" | "stop" | "isPlaying">;
}

export function replyOptions(payload: ReplyPayload) {
  return {
    ...(typeof payload === "string" ? { content: payload } : payload),
    allowedMentions: { parse: [] as never[], repliedUser: false },
  };
}

export class DiscordResourceGateway implements ResourceGateway {
  public readonly voice: VoicePlayer;

  public constructor(
    private readonly client: Client,
    private readonly active: () => boolean = () => true,
    warn: (message: string) => void = () => {},
  ) {
    this.voice = new VoicePlayer(client, active, warn);
  }

  public async sendBackground(
    guildId: string,
    channelId: string,
    content: ReplyPayload,
  ): Promise<string> {
    if (!this.active() || !this.client.isReady()) {
      throw new RpcError(ErrorCode.Unavailable, "Discord gateway unavailable");
    }
    const guild = this.client.guilds.cache.get(guildId);
    const channel = guild?.channels.cache.get(channelId);
    const bot = guild?.members.me;
    if (
      !channel ||
      (channel.type !== ChannelType.GuildText &&
        channel.type !== ChannelType.GuildAnnouncement &&
        channel.type !== ChannelType.GuildForum) ||
      !bot ||
      !channel
        .permissionsFor(bot)
        ?.has([PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages])
    ) {
      throw new RpcError(
        ErrorCode.PermissionDenied,
        "DISON cannot post in this channel; check its Discord permissions and the channel ID",
      );
    }
    if (channel.type === ChannelType.GuildForum) {
      const message = replyOptions(content);
      const name = message.content?.trim().split(/\r?\n/, 1)[0]?.slice(0, 100);
      if (!name) {
        throw new RpcError(ErrorCode.InvalidParams, "Forum posts require a text title");
      }
      return (await channel.threads.create({ name, message })).id;
    }
    return (await channel.send(replyOptions(content))).id;
  }

  public async execute(operation: ResourceOperation, context: ResourceContext): Promise<Json> {
    if (!this.client.isReady()) {
      throw new RpcError(ErrorCode.Unavailable, "Discord gateway unavailable");
    }
    const guild = context.guildId ? this.client.guilds.cache.get(context.guildId) : undefined;
    if (isMutationMethod(operation.method)) {
      return executeMutation(guild, context.userId, operation as MutationOperation);
    }
    const actor = guild?.members.cache.get(context.userId);
    const bot = guild?.members.me;
    if (operation.method === "message.fetch") {
      const channel = guild?.channels.cache.get(operation.channelId);
      if (
        !channel ||
        (channel.type !== ChannelType.GuildText &&
          channel.type !== ChannelType.GuildAnnouncement) ||
        !guild ||
        !actor ||
        actor.user.bot ||
        !bot ||
        !channel
          .permissionsFor(actor)
          ?.has([PermissionFlagsBits.ViewChannel, PermissionFlagsBits.ReadMessageHistory]) ||
        !channel
          .permissionsFor(bot)
          ?.has([PermissionFlagsBits.ViewChannel, PermissionFlagsBits.ReadMessageHistory])
      ) {
        throw new RpcError(ErrorCode.PermissionDenied, "Message history unavailable");
      }
      const message = await channel.messages.fetch({
        message: operation.id,
        cache: false,
        force: true,
      });
      return {
        id: message.id,
        channelId: message.channelId,
        guildId: guild.id,
        authorId: message.author.id,
        authorBot: message.author.bot,
        content: message.content,
      };
    }
    if (operation.method === "channel.send") {
      const channel = guild?.channels.cache.get(operation.id);
      if (
        !channel ||
        (channel.type !== ChannelType.GuildText &&
          channel.type !== ChannelType.GuildAnnouncement) ||
        !actor ||
        actor.user.bot ||
        !bot ||
        !channel
          .permissionsFor(actor)
          ?.has([PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages]) ||
        !channel
          .permissionsFor(bot)
          ?.has([PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages])
      ) {
        throw new RpcError(ErrorCode.PermissionDenied, "Channel unavailable or not writable");
      }
      const message = await channel.send(replyOptions(operation.content));
      return message.id;
    }
    if (operation.method !== "resource.get") {
      throw new RpcError(ErrorCode.MethodNotFound, "Unknown resource operation");
    }
    if (operation.kind === "guild") {
      return guild && guild.id === operation.id
        ? { kind: "guild", id: guild.id, name: guild.name }
        : null;
    }
    if (operation.kind === "member") {
      const member = guild?.members.cache.get(operation.id);
      return member
        ? {
            kind: "member",
            id: member.id,
            guildId: member.guild.id,
            username: member.user.username,
            bot: member.user.bot,
            displayName: member.displayName,
            roleIds: [...member.roles.cache.keys()],
            permissions: member.permissions.bitfield.toString(),
          }
        : null;
    }
    if (operation.kind === "role") {
      const role = guild?.roles.cache.get(operation.id);
      return role
        ? {
            kind: "role",
            id: role.id,
            guildId: role.guild.id,
            name: role.name,
            color: role.color,
            permissions: role.permissions.bitfield.toString(),
          }
        : null;
    }
    if (operation.kind === "user") {
      const user =
        operation.id === context.userId
          ? this.client.users.cache.get(operation.id)
          : guild?.members.cache.get(operation.id)?.user;
      return user ? { kind: "user", id: user.id, username: user.username, bot: user.bot } : null;
    }
    const channel = guild?.channels.cache.get(operation.id);
    if (
      !channel ||
      !actor ||
      actor.user.bot ||
      !bot ||
      !channel.permissionsFor(actor)?.has(PermissionFlagsBits.ViewChannel) ||
      !channel.permissionsFor(bot)?.has(PermissionFlagsBits.ViewChannel)
    ) {
      return null;
    }
    const channelType =
      channel.type === ChannelType.GuildText || channel.type === ChannelType.GuildAnnouncement
        ? "text"
        : channel.isVoiceBased()
          ? "voice"
          : "other";
    return {
      kind: "channel",
      id: channel.id,
      guildId: channel.guildId,
      name: channel.name,
      channelType,
    };
  }
}
