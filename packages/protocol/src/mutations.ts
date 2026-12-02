import { parseReply } from "./messages.js";
import type { ReplyPayload } from "./messages.js";
import { isSnowflake } from "./resources.js";

export const mutationCapabilities = {
  "message.edit": "discord.message.manage",
  "message.delete": "discord.message.manage",
  "channel.create": "discord.channel.manage",
  "channel.rename": "discord.channel.manage",
  "channel.delete": "discord.channel.manage",
  "role.create": "discord.role.manage",
  "role.rename": "discord.role.manage",
  "role.delete": "discord.role.manage",
  "member.addRole": "discord.role.manage",
  "member.removeRole": "discord.role.manage",
  "member.kick": "discord.member.manage",
  "member.ban": "discord.member.manage",
  "webhook.create": "discord.webhook.manage",
  "webhook.delete": "discord.webhook.manage",
  "member.timeout": "discord.member.manage",
  "member.unban": "discord.member.manage",
  "message.react": "discord.message.react",
  "message.unreact": "discord.message.react",
  "thread.create": "discord.channel.manage",
  "thread.archive": "discord.channel.manage",
  "thread.delete": "discord.channel.manage",
  "channel.move": "discord.channel.manage",
  "permission.channel": "discord.resource.read",
  "permission.role": "discord.role.manage",
} as const;

export type MutationMethod = keyof typeof mutationCapabilities;
export type MutationOperation =
  | { method: "message.edit"; id: string; channelId: string; content: ReplyPayload }
  | { method: "message.delete"; id: string; channelId: string }
  | {
      method: "channel.create";
      id: string;
      name: string;
      channelType: "text" | "voice" | "category";
    }
  | {
      method: "channel.rename" | "role.create" | "role.rename" | "webhook.create";
      id: string;
      name: string;
    }
  | { method: "channel.delete" | "role.delete" | "member.kick" | "member.ban"; id: string }
  | { method: "member.addRole" | "member.removeRole"; id: string; roleId: string }
  | { method: "webhook.delete"; id: string; channelId: string }
  | { method: "member.timeout"; id: string; durationMs: number | null }
  | { method: "member.unban" | "thread.delete" | "permission.channel"; id: string }
  | { method: "message.react" | "message.unreact"; id: string; channelId: string; emoji: string }
  | { method: "thread.create"; id: string; name: string }
  | { method: "thread.archive"; id: string; archived: boolean }
  | { method: "channel.move"; id: string; categoryId: string | null }
  | { method: "permission.role"; id: string; permissions: string };

export function isMutationMethod(method: string): method is MutationMethod {
  return Object.hasOwn(mutationCapabilities, method);
}

export function parseMutationOperation(
  method: MutationMethod,
  params: Record<string, unknown>,
): MutationOperation {
  const id = params.id;
  const exact = (...keys: string[]) =>
    Object.keys(params).length === keys.length + 2 &&
    Object.hasOwn(params, "scope") &&
    keys.every((key) => Object.hasOwn(params, key));
  if (!isSnowflake(id)) {
    throw new Error("Invalid mutation ID");
  }
  const name = params.name;
  if (
    method === "channel.create" &&
    exact("name", "channelType") &&
    typeof name === "string" &&
    name.trim().length > 0 &&
    name.length <= 100 &&
    (params.channelType === "text" ||
      params.channelType === "voice" ||
      params.channelType === "category")
  ) {
    return { method, id, name, channelType: params.channelType };
  }
  if (
    (method === "channel.rename" ||
      method === "role.create" ||
      method === "role.rename" ||
      method === "webhook.create") &&
    exact("name") &&
    typeof name === "string" &&
    name.trim().length > 0 &&
    name.length <= 80
  ) {
    return { method, id, name };
  }
  if (
    (method === "channel.delete" ||
      method === "role.delete" ||
      method === "member.kick" ||
      method === "member.ban") &&
    exact()
  ) {
    return { method, id };
  }
  if (
    (method === "member.addRole" || method === "member.removeRole") &&
    exact("roleId") &&
    isSnowflake(params.roleId)
  ) {
    return { method, id, roleId: params.roleId };
  }
  if (method === "message.edit" && exact("channelId", "content") && isSnowflake(params.channelId)) {
    return { method, id, channelId: params.channelId, content: parseReply(params.content) };
  }
  if (
    (method === "message.delete" || method === "webhook.delete") &&
    exact("channelId") &&
    isSnowflake(params.channelId)
  ) {
    return { method, id, channelId: params.channelId };
  }
  if (
    (method === "member.unban" || method === "thread.delete" || method === "permission.channel") &&
    exact()
  ) {
    return { method, id };
  }
  if (
    method === "member.timeout" &&
    exact("durationMs") &&
    (params.durationMs === null ||
      (typeof params.durationMs === "number" &&
        Number.isSafeInteger(params.durationMs) &&
        params.durationMs > 0 &&
        params.durationMs <= 2419200000))
  ) {
    return { method, id, durationMs: params.durationMs };
  }
  if (
    (method === "message.react" || method === "message.unreact") &&
    exact("channelId", "emoji") &&
    isSnowflake(params.channelId) &&
    typeof params.emoji === "string" &&
    params.emoji.length <= 64 &&
    (isSnowflake(params.emoji) ||
      /\p{Extended_Pictographic}|\p{Regional_Indicator}|\u20e3/u.test(params.emoji)) &&
    !/[\s\p{Cc}]/u.test(params.emoji)
  ) {
    return { method, id, channelId: params.channelId, emoji: params.emoji };
  }
  if (
    method === "thread.create" &&
    exact("name") &&
    typeof name === "string" &&
    name.trim().length > 0 &&
    name.length <= 100
  ) {
    return { method, id, name };
  }
  if (method === "thread.archive" && exact("archived") && typeof params.archived === "boolean") {
    return { method, id, archived: params.archived };
  }
  if (
    method === "channel.move" &&
    exact("categoryId") &&
    (params.categoryId === null || isSnowflake(params.categoryId))
  ) {
    return { method, id, categoryId: params.categoryId };
  }
  if (
    method === "permission.role" &&
    exact("permissions") &&
    typeof params.permissions === "string" &&
    /^\d{1,30}$/.test(params.permissions)
  ) {
    return { method, id, permissions: params.permissions };
  }
  throw new Error("Invalid mutation parameters");
}
