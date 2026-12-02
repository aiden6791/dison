import type { Json } from "./types.js";

export type ActionKind = "command" | "button" | "select" | "modal";
export type ActionDefinition = { kind: ActionKind; name: string; description: string };
export type ActionSnapshot = {
  kind: "message" | "slash" | "button" | "select" | "modal";
  name: string;
  userId: string;
  channelId: string;
  guildId: string | null;
  args: string[];
  values: string[];
  fields: Record<string, string>;
};
export type WorkerRegistration = { listeners: boolean; actions: ActionDefinition[] };

function object(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function strings(value: unknown, limit: number, length: number): value is string[] {
  return (
    Array.isArray(value) &&
    value.length <= limit &&
    value.every((item) => typeof item === "string" && item.length <= length)
  );
}

export function parseActionDefinition(value: unknown): ActionDefinition {
  if (
    !object(value) ||
    Object.keys(value).length !== 3 ||
    typeof value.name !== "string" ||
    typeof value.description !== "string"
  ) {
    throw new Error("Invalid action definition");
  }
  const kind = value.kind;
  if (kind === "command") {
    if (
      !/^[a-z0-9_-]{1,32}$/.test(value.name) ||
      !value.description.trim() ||
      value.description.length > 100
    ) {
      throw new Error("Invalid command");
    }
  } else if (
    (kind !== "button" && kind !== "select" && kind !== "modal") ||
    !/^[A-Za-z0-9_.:-]{1,100}$/.test(value.name) ||
    value.description !== ""
  ) {
    throw new Error("Invalid interaction handler");
  }
  return { kind, name: value.name, description: value.description };
}

export function parseWorkerRegistration(value: Json): WorkerRegistration {
  if (
    !object(value) ||
    Object.keys(value).length !== 2 ||
    typeof value.listeners !== "boolean" ||
    !Array.isArray(value.actions) ||
    value.actions.length > 64
  ) {
    throw new Error("Invalid worker registration");
  }
  const actions = value.actions.map(parseActionDefinition);
  if (new Set(actions.map((action) => action.kind + ":" + action.name)).size !== actions.length) {
    throw new Error("Duplicate worker action");
  }
  return { listeners: value.listeners, actions };
}

export function parseActionSnapshot(value: unknown): ActionSnapshot {
  if (
    !object(value) ||
    Object.keys(value).length !== 8 ||
    typeof value.name !== "string" ||
    typeof value.userId !== "string" ||
    typeof value.channelId !== "string" ||
    !(value.guildId === null || typeof value.guildId === "string") ||
    !strings(value.args, 64, 2000) ||
    !strings(value.values, 25, 100) ||
    !object(value.fields) ||
    Object.keys(value.fields).length > 25 ||
    !Object.entries(value.fields).every(
      ([key, item]) => key.length <= 100 && typeof item === "string" && item.length <= 4000,
    )
  ) {
    throw new Error("Invalid action snapshot");
  }
  const kind = value.kind;
  if (
    kind !== "message" &&
    kind !== "slash" &&
    kind !== "button" &&
    kind !== "select" &&
    kind !== "modal"
  ) {
    throw new Error("Invalid action kind");
  }
  parseActionDefinition({
    kind: kind === "message" || kind === "slash" ? "command" : kind,
    name: value.name,
    description: kind === "message" || kind === "slash" ? "Command" : "",
  });
  return {
    kind,
    name: value.name,
    userId: value.userId,
    channelId: value.channelId,
    guildId: value.guildId,
    args: value.args,
    values: value.values,
    fields: Object.fromEntries(Object.entries(value.fields)) as Record<string, string>,
  };
}
