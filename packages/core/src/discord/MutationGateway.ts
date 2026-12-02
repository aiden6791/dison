import { ChannelType, PermissionFlagsBits, PermissionsBitField } from "discord.js";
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
        type:
          operation.channelType === "text"
            ? ChannelType.GuildText
            : operation.channelType === "voice"
              ? ChannelType.GuildVoice
              : ChannelType.GuildCategory,
        reason,
      });
      return created.id;
    }
    case "channel.rename":
    case "channel.delete": {
      requireChannel(PermissionFlagsBits.ManageChannels);
      if (
        !channel ||
        (channel.type !== ChannelType.GuildText &&
          channel.type !== ChannelType.GuildVoice &&
          channel.type !== ChannelType.GuildCategory)
      ) {
        return denied();
      }
      if (operation.method === "channel.rename") {
        await channel.setName(operation.name, reason);
      } else {
        if (channel.type === ChannelType.GuildCategory && channel.children.cache.size !== 0) {
          return denied();
        }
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
    case "member.timeout": {
      requireGuild(PermissionFlagsBits.ModerateMembers);
      const member = memberAllowed();
      if (!member.moderatable || member.permissions.has(PermissionFlagsBits.Administrator)) {
        return denied();
      }
      await member.timeout(operation.durationMs, reason);
      return null;
    }
    case "member.unban": {
      requireGuild(PermissionFlagsBits.BanMembers);
      if (operation.id === actor.id || operation.id === bot.id || operation.id === guild.ownerId) {
        return denied();
      }
      await guild.bans.remove(operation.id, reason);
      return null;
    }
    case "message.react":
    case "message.unreact": {
      requireChannel(PermissionFlagsBits.ReadMessageHistory);
      if (operation.method === "message.react") {
        requireChannel(PermissionFlagsBits.AddReactions);
      }
      if (!channel || channel.type !== ChannelType.GuildText) {
        return denied();
      }
      const message = await channel.messages.fetch({
        message: operation.id,
        cache: false,
        force: true,
      });
      if (operation.method === "message.react") {
        await message.react(operation.emoji);
      } else {
        const reaction = message.reactions.resolve(operation.emoji);
        if (reaction?.me) {
          await reaction.users.remove(bot.id);
        }
      }
      return null;
    }
    case "thread.create": {
      requireChannel(PermissionFlagsBits.CreatePublicThreads);
      if (!channel || channel.type !== ChannelType.GuildText) {
        return denied();
      }
      const thread = await channel.threads.create({
        name: operation.name,
        type: ChannelType.PublicThread,
        autoArchiveDuration: 60,
        reason,
      });
      return thread.id;
    }
    case "thread.archive":
    case "thread.delete": {
      requireChannel(PermissionFlagsBits.ManageThreads);
      if (!channel || channel.type !== ChannelType.PublicThread || !channel.parent) {
        return denied();
      }
      if (
        !channel.parent.permissionsFor(actor)?.has(PermissionFlagsBits.ViewChannel) ||
        !channel.parent.permissionsFor(bot)?.has(PermissionFlagsBits.ViewChannel)
      ) {
        return denied();
      }
      if (operation.method === "thread.archive") {
        await channel.setArchived(operation.archived, reason);
      } else {
        await channel.delete(reason);
      }
      return null;
    }
    case "channel.move": {
      requireChannel(PermissionFlagsBits.ManageChannels);
      if (
        !channel ||
        (channel.type !== ChannelType.GuildText && channel.type !== ChannelType.GuildVoice)
      ) {
        return denied();
      }
      if (operation.categoryId !== null) {
        const category = guild.channels.cache.get(operation.categoryId);
        if (
          !category ||
          category.type !== ChannelType.GuildCategory ||
          !category
            .permissionsFor(actor)
            ?.has([PermissionFlagsBits.ViewChannel, PermissionFlagsBits.ManageChannels]) ||
          !category
            .permissionsFor(bot)
            ?.has([PermissionFlagsBits.ViewChannel, PermissionFlagsBits.ManageChannels])
        ) {
          return denied();
        }
      }
      await channel.setParent(operation.categoryId, { lockPermissions: false, reason });
      return null;
    }
    case "permission.channel": {
      requireChannel(PermissionFlagsBits.ViewChannel);
      const effective = channel?.permissionsFor(actor);
      if (!effective) {
        return denied();
      }
      return effective.bitfield.toString();
    }
    case "permission.role": {
      requireGuild(PermissionFlagsBits.ManageRoles);
      const role = guild.roles.cache.get(operation.id);
      const mask = BigInt(operation.permissions);
      if (
        !role ||
        !roleAllowed(guild, actor, bot, role) ||
        !role.editable ||
        role.permissions.has(PermissionFlagsBits.Administrator, false) ||
        (mask & PermissionFlagsBits.Administrator) !== 0n ||
        (mask & ~PermissionsBitField.All) !== 0n ||
        !actor.permissions.has(mask) ||
        !bot.permissions.has(mask)
      ) {
        return denied();
      }
      await role.setPermissions(mask, reason);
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
