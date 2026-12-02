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
} as const;

export type MutationMethod = keyof typeof mutationCapabilities;
export type MutationOperation =
  | { method: "message.edit"; id: string; channelId: string; content: ReplyPayload }
  | { method: "message.delete"; id: string; channelId: string }
  | { method: "channel.create"; id: string; name: string; channelType: "text" | "voice" }
  | {
      method: "channel.rename" | "role.create" | "role.rename" | "webhook.create";
      id: string;
      name: string;
    }
  | { method: "channel.delete" | "role.delete" | "member.kick" | "member.ban"; id: string }
  | { method: "member.addRole" | "member.removeRole"; id: string; roleId: string }
  | { method: "webhook.delete"; id: string; channelId: string };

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
    (params.channelType === "text" || params.channelType === "voice")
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
  throw new Error("Invalid mutation parameters");
}
