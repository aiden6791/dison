import { ChannelType, PermissionFlagsBits } from "discord.js";
import type { Guild, GuildMember, Role } from "discord.js";

import { ErrorCode, RpcError } from "@dison/protocol";
import type { Json, MutationOperation } from "@dison/protocol";

import { replyOptions } from "./ResourceGateway.js";

const reason = "DISON plugin operation";

function denied(): never {
  throw new RpcError(ErrorCode.PermissionDenied, "Discord management permission denied");
}

function roleAllowed(guild: Guild, actor: GuildMember, bot: GuildMember, role: Role): boolean {
  return (
    role.id !== guild.id &&
    !role.managed &&
    bot.roles.highest.comparePositionTo(role) > 0 &&
    (actor.id === guild.ownerId || actor.roles.highest.comparePositionTo(role) > 0) &&
    actor.permissions.has(role.permissions.bitfield) &&
    bot.permissions.has(role.permissions.bitfield)
  );
}

export async function executeMutation(
  guild: Guild | undefined,
  userId: string,
  operation: MutationOperation,
): Promise<Json> {
  const actor = guild?.members.cache.get(userId);
  const bot = guild?.members.me;
  if (!guild || !actor || !bot || actor.user.bot) {
    return denied();
  }
  const requireGuild = (permission: bigint): void => {
    if (!actor.permissions.has(permission) || !bot.permissions.has(permission)) {
      denied();
    }
  };
  const channelId = "channelId" in operation ? operation.channelId : operation.id;
  const channel = guild.channels.cache.get(channelId);
  const requireChannel = (permission: bigint): void => {
    if (
      !channel ||
      !channel.permissionsFor(actor)?.has([PermissionFlagsBits.ViewChannel, permission]) ||
      !channel.permissionsFor(bot)?.has([PermissionFlagsBits.ViewChannel, permission])
    ) {
      denied();
    }
  };
  const target = guild.members.cache.get(operation.id);
  const memberAllowed = (): GuildMember => {
    if (
      !target ||
      target.id === actor.id ||
      target.id === bot.id ||
      target.id === guild.ownerId ||
      bot.roles.highest.comparePositionTo(target.roles.highest) <= 0 ||
      (actor.id !== guild.ownerId &&
        actor.roles.highest.comparePositionTo(target.roles.highest) <= 0)
    ) {
      return denied();
    }
    return target;
  };

  switch (operation.method) {
    case "message.edit":
    case "message.delete": {
      requireChannel(PermissionFlagsBits.ManageMessages);
      if (
        !channel ||
        (channel.type !== ChannelType.GuildText && channel.type !== ChannelType.GuildAnnouncement)
      ) {
        return denied();
      }
      const message = await channel.messages.fetch({
        message: operation.id,
        cache: false,
        force: true,
      });
      if (operation.method === "message.edit") {
        if (message.author.id !== bot.id || !message.editable) {
          return denied();
        }
        await message.edit(replyOptions(operation.content));
      } else {
        if (!message.deletable) {
          return denied();
        }
        await message.delete();
      }
      return null;
    }
    case "channel.create": {
      requireGuild(PermissionFlagsBits.ManageChannels);
      if (operation.id !== guild.id) {
        return denied();
      }
      const created = await guild.channels.create({
        name: operation.name,
        type: operation.channelType === "text" ? ChannelType.GuildText : ChannelType.GuildVoice,
        reason,
      });
      return created.id;
    }
    case "channel.rename":
    case "channel.delete": {
      requireChannel(PermissionFlagsBits.ManageChannels);
      if (
        !channel ||
        (channel.type !== ChannelType.GuildText && channel.type !== ChannelType.GuildVoice)
      ) {
        return denied();
      }
      if (operation.method === "channel.rename") {
        await channel.setName(operation.name, reason);
      } else {
        await channel.delete(reason);
      }
      return null;
    }
    case "role.create": {
      requireGuild(PermissionFlagsBits.ManageRoles);
      if (operation.id !== guild.id) {
        return denied();
      }
      return (await guild.roles.create({ name: operation.name, permissions: [], reason })).id;
    }
    case "role.rename":
    case "role.delete": {
      requireGuild(PermissionFlagsBits.ManageRoles);
      const role = guild.roles.cache.get(operation.id);
      if (!role || !roleAllowed(guild, actor, bot, role) || !role.editable) {
        return denied();
      }
      if (operation.method === "role.rename") {
        await role.setName(operation.name, reason);
      } else {
        await role.delete(reason);
      }
      return null;
    }
    case "member.addRole":
    case "member.removeRole": {
      requireGuild(PermissionFlagsBits.ManageRoles);
      const member = memberAllowed();
      const role = guild.roles.cache.get(operation.roleId);
      if (!role || !roleAllowed(guild, actor, bot, role) || !role.editable) {
        return denied();
      }
      if (operation.method === "member.addRole") {
        await member.roles.add(role, reason);
      } else {
        await member.roles.remove(role, reason);
      }
      return null;
    }
    case "member.kick": {
      requireGuild(PermissionFlagsBits.KickMembers);
      const member = memberAllowed();
      if (!member.kickable) {
        return denied();
      }
      await member.kick(reason);
      return null;
    }
    case "member.ban": {
      requireGuild(PermissionFlagsBits.BanMembers);
      const member = memberAllowed();
      if (!member.bannable) {
        return denied();
      }
      await member.ban({ reason, deleteMessageSeconds: 0 });
      return null;
    }
    case "webhook.create":
    case "webhook.delete": {
      requireChannel(PermissionFlagsBits.ManageWebhooks);
      if (
        !channel ||
        (channel.type !== ChannelType.GuildText && channel.type !== ChannelType.GuildAnnouncement)
      ) {
        return denied();
      }
      if (operation.method === "webhook.create") {
        const webhook = await channel.createWebhook({ name: operation.name, reason });
        return webhook.id;
      }
      const webhook = (await channel.fetchWebhooks()).get(operation.id);
      if (!webhook || webhook.owner?.id !== bot.id || webhook.channelId !== channel.id) {
        return denied();
      }
      await webhook.delete(reason);
      return null;
    }
  }
}
