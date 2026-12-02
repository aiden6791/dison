import { isMutationMethod, parseMutationOperation } from "./mutations.js";
import type { MutationOperation } from "./mutations.js";
import type { ReplyPayload } from "./messages.js";
import { parseReply } from "./messages.js";

export type ResourceKind = "guild" | "user" | "channel" | "member" | "role";
export type GuildSnapshot = { kind: "guild"; id: string; name: string };
export type UserSnapshot = { kind: "user"; id: string; username: string; bot: boolean };
export type ChannelSnapshot = {
  kind: "channel";
  id: string;
  guildId: string;
  name: string;
  channelType: "text" | "voice" | "other";
};
export type MemberSnapshot = {
  kind: "member";
  id: string;
  guildId: string;
  username: string;
  bot: boolean;
  displayName: string;
  roleIds: string[];
  permissions: string;
};
export type RoleSnapshot = {
  kind: "role";
  id: string;
  guildId: string;
  name: string;
  color: number;
  permissions: string;
};
export type ResourceSnapshot =
  | GuildSnapshot
  | UserSnapshot
  | ChannelSnapshot
  | MemberSnapshot
  | RoleSnapshot;
export type ResourceOperation =
  | { method: "resource.get"; kind: ResourceKind; id: string }
  | { method: "channel.send"; id: string; content: ReplyPayload }
  | { method: "message.fetch"; id: string; channelId: string }
  | MutationOperation;

export function isSnowflake(value: unknown): value is string {
  return typeof value === "string" && /^[1-9]\d{16,19}$/.test(value);
}

export function parseResourceOperation(
  method: string,
  params: Record<string, unknown>,
): ResourceOperation {
  if (isMutationMethod(method)) {
    return parseMutationOperation(method, params);
  }
  if (!isSnowflake(params.id)) {
    throw new Error("Invalid resource ID");
  }
  if (
    method === "resource.get" &&
    Object.keys(params).length === 3 &&
    (params.kind === "guild" ||
      params.kind === "channel" ||
      params.kind === "user" ||
      params.kind === "member" ||
      params.kind === "role")
  ) {
    return { method, kind: params.kind, id: params.id };
  }
  if (method === "channel.send" && Object.keys(params).length === 3) {
    return { method, id: params.id, content: parseReply(params.content) };
  }
  if (
    method === "message.fetch" &&
    Object.keys(params).length === 3 &&
    isSnowflake(params.channelId)
  ) {
    return { method, id: params.id, channelId: params.channelId };
  }
  throw new Error("Invalid resource operation");
}

export function parseResourceSnapshot(value: unknown): ResourceSnapshot {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("Invalid resource snapshot");
  }
  const item = value as Record<string, unknown>;
  const name = (input: unknown): input is string =>
    typeof input === "string" && input.length > 0 && input.length <= 100;
  if (!isSnowflake(item.id)) {
    throw new Error("Invalid resource snapshot ID");
  }
  if (item.kind === "guild" && name(item.name) && Object.keys(item).length === 3) {
    return { kind: "guild", id: item.id, name: item.name };
  }
  if (
    item.kind === "user" &&
    name(item.username) &&
    typeof item.bot === "boolean" &&
    Object.keys(item).length === 4
  ) {
    return { kind: "user", id: item.id, username: item.username, bot: item.bot };
  }
  if (
    item.kind === "channel" &&
    name(item.name) &&
    isSnowflake(item.guildId) &&
    (item.channelType === "text" || item.channelType === "voice" || item.channelType === "other") &&
    Object.keys(item).length === 5
  ) {
    return {
      kind: "channel",
      id: item.id,
      guildId: item.guildId,
      name: item.name,
      channelType: item.channelType,
    };
  }
  const permissions = (input: unknown): input is string =>
    typeof input === "string" && /^\d{1,30}$/.test(input);
  if (
    item.kind === "member" &&
    isSnowflake(item.guildId) &&
    name(item.username) &&
    name(item.displayName) &&
    typeof item.bot === "boolean" &&
    permissions(item.permissions) &&
    Array.isArray(item.roleIds) &&
    item.roleIds.length <= 250 &&
    item.roleIds.every(isSnowflake) &&
    Object.keys(item).length === 8
  ) {
    return {
      kind: "member",
      id: item.id,
      guildId: item.guildId,
      username: item.username,
      bot: item.bot,
      displayName: item.displayName,
      roleIds: [...item.roleIds],
      permissions: item.permissions,
    };
  }
  if (
    item.kind === "role" &&
    isSnowflake(item.guildId) &&
    name(item.name) &&
    typeof item.color === "number" &&
    Number.isInteger(item.color) &&
    item.color >= 0 &&
    item.color <= 0xffffff &&
    permissions(item.permissions) &&
    Object.keys(item).length === 6
  ) {
    return {
      kind: "role",
      id: item.id,
      guildId: item.guildId,
      name: item.name,
      color: item.color,
      permissions: item.permissions,
    };
  }
  throw new Error("Invalid resource snapshot");
}

export type FetchedMessage = {
  id: string;
  channelId: string;
  guildId: string;
  authorId: string;
  content: string;
  authorBot: boolean;
};

export function parseFetchedMessage(value: unknown): FetchedMessage {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("Invalid fetched message");
  }
  const item = value as Record<string, unknown>;
  if (
    Object.keys(item).length !== 6 ||
    !isSnowflake(item.id) ||
    !isSnowflake(item.channelId) ||
    !isSnowflake(item.guildId) ||
    !isSnowflake(item.authorId) ||
    typeof item.authorBot !== "boolean" ||
    typeof item.content !== "string" ||
    item.content.length > 4000
  ) {
    throw new Error("Invalid fetched message");
  }
  return {
    id: item.id,
    channelId: item.channelId,
    guildId: item.guildId,
    authorId: item.authorId,
    content: item.content,
    authorBot: item.authorBot,
  };
}
