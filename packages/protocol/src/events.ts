import { isSnowflake } from "./resources.js";

export const gatewayEventNames = [
  "messageCreate",
  "messageDelete",
  "guildMemberAdd",
  "guildMemberRemove",
  "guildCreate",
  "guildDelete",
  "voiceStateUpdate",
] as const;

export type GatewayEventName = (typeof gatewayEventNames)[number];
export type GatewayEventSnapshot =
  | { type: "messageDelete"; id: string; channelId: string; guildId: string | null }
  | {
      type: "guildMemberAdd" | "guildMemberRemove";
      guildId: string;
      userId: string;
      username: string | null;
    }
  | { type: "guildCreate" | "guildDelete"; guildId: string; name: string }
  | {
      type: "voiceStateUpdate";
      guildId: string;
      userId: string;
      oldChannelId: string | null;
      channelId: string | null;
    };

export function isGatewayEventName(value: unknown): value is GatewayEventName {
  return typeof value === "string" && gatewayEventNames.some((name) => name === value);
}

export function parseGatewayEvent(value: unknown): GatewayEventSnapshot {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("Invalid event snapshot");
  }
  const item = value as Record<string, unknown>;
  const nullableId = (id: unknown): id is string | null => id === null || isSnowflake(id);
  if (
    item.type === "messageDelete" &&
    Object.keys(item).length === 4 &&
    isSnowflake(item.id) &&
    isSnowflake(item.channelId) &&
    nullableId(item.guildId)
  ) {
    return { type: item.type, id: item.id, channelId: item.channelId, guildId: item.guildId };
  }
  if (!isSnowflake(item.guildId)) {
    throw new Error("Invalid event guild");
  }
  if (
    (item.type === "guildMemberAdd" || item.type === "guildMemberRemove") &&
    Object.keys(item).length === 4 &&
    isSnowflake(item.userId) &&
    (item.username === null || (typeof item.username === "string" && item.username.length <= 100))
  ) {
    return { type: item.type, guildId: item.guildId, userId: item.userId, username: item.username };
  }
  if (
    (item.type === "guildCreate" || item.type === "guildDelete") &&
    Object.keys(item).length === 3 &&
    typeof item.name === "string" &&
    item.name.length > 0 &&
    item.name.length <= 100
  ) {
    return { type: item.type, guildId: item.guildId, name: item.name };
  }
  if (
    item.type === "voiceStateUpdate" &&
    Object.keys(item).length === 5 &&
    isSnowflake(item.userId) &&
    nullableId(item.oldChannelId) &&
    nullableId(item.channelId)
  ) {
    return {
      type: item.type,
      guildId: item.guildId,
      userId: item.userId,
      oldChannelId: item.oldChannelId,
      channelId: item.channelId,
    };
  }
  throw new Error("Invalid gateway event");
}
