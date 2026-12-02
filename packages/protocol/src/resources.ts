import type { ReplyPayload } from "./messages.js";
import { parseReply } from "./messages.js";

export type ResourceKind = "guild" | "user" | "channel";
export type GuildSnapshot = { kind: "guild"; id: string; name: string };
export type UserSnapshot = { kind: "user"; id: string; username: string; bot: boolean };
export type ChannelSnapshot = {
  kind: "channel";
  id: string;
  guildId: string;
  name: string;
  channelType: "text" | "voice" | "other";
};
export type ResourceSnapshot = GuildSnapshot | UserSnapshot | ChannelSnapshot;
export type ResourceOperation =
  | { method: "resource.get"; kind: ResourceKind; id: string }
  | { method: "channel.send"; id: string; content: ReplyPayload };

export function isSnowflake(value: unknown): value is string {
  return typeof value === "string" && /^[1-9]\d{16,19}$/.test(value);
}

export function parseResourceOperation(
  method: string,
  params: Record<string, unknown>,
): ResourceOperation {
  if (!isSnowflake(params.id)) {
    throw new Error("Invalid resource ID");
  }
  if (
    method === "resource.get" &&
    Object.keys(params).length === 3 &&
    (params.kind === "guild" || params.kind === "channel" || params.kind === "user")
  ) {
    return { method, kind: params.kind, id: params.id };
  }
  if (method === "channel.send" && Object.keys(params).length === 3) {
    return { method, id: params.id, content: parseReply(params.content) };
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
  throw new Error("Invalid resource snapshot");
}
