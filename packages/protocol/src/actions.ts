import { isGatewayEventName } from "./events.js";
import type { GatewayEventName } from "./events.js";
import type { Json } from "./types.js";

export type ActionKind = "command" | "button" | "select" | "modal";
export type CommandOption = {
  name: string;
  description: string;
  type: "string" | "integer" | "boolean";
  required: boolean;
};
export type OptionValue = string | number | boolean;
export type ActionDefinition = {
  kind: ActionKind;
  name: string;
  description: string;
  options?: CommandOption[];
  opensModal?: boolean;
};
export type ActionSnapshot = {
  kind: "message" | "slash" | "button" | "select" | "modal";
  name: string;
  userId: string;
  channelId: string;
  guildId: string | null;
  args: string[];
  values: string[];
  fields: Record<string, string>;
  options?: Record<string, OptionValue>;
};
export type WorkerRegistration = {
  listeners: boolean;
  actions: ActionDefinition[];
  events?: GatewayEventName[];
  services?: string[];
};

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
    !Object.keys(value).every((key) =>
      ["kind", "name", "description", "options", "opensModal"].includes(key),
    ) ||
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
  const definition: ActionDefinition = { kind, name: value.name, description: value.description };
  if (value.options !== undefined) {
    if (kind !== "command" || !Array.isArray(value.options) || value.options.length > 25) {
      throw new Error("Invalid command options");
    }
    const names = new Set<string>();
    let optionalSeen = false;
    definition.options = value.options.map((item: unknown) => {
      if (
        !object(item) ||
        Object.keys(item).length !== 4 ||
        typeof item.name !== "string" ||
        !/^[a-z0-9_-]{1,32}$/.test(item.name) ||
        typeof item.description !== "string" ||
        !item.description.trim() ||
        item.description.length > 100 ||
        (item.type !== "string" && item.type !== "integer" && item.type !== "boolean") ||
        typeof item.required !== "boolean" ||
        names.has(item.name) ||
        (optionalSeen && item.required)
      ) {
        throw new Error("Invalid command option");
      }
      names.add(item.name);
      if (!item.required) {
        optionalSeen = true;
      }
      return {
        name: item.name,
        description: item.description,
        type: item.type,
        required: item.required,
      };
    });
  }
  if (value.opensModal !== undefined) {
    if (kind === "modal" || typeof value.opensModal !== "boolean") {
      throw new Error("Invalid modal response mode");
    }
    definition.opensModal = value.opensModal;
  }
  return definition;
}

export function parseWorkerRegistration(value: Json): WorkerRegistration {
  if (
    !object(value) ||
    !Object.keys(value).every((key) =>
      ["listeners", "actions", "events", "services"].includes(key),
    ) ||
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
  const registration: WorkerRegistration = { listeners: value.listeners, actions };
  if (value.events !== undefined) {
    if (
      !Array.isArray(value.events) ||
      value.events.length > 16 ||
      !value.events.every(isGatewayEventName) ||
      new Set(value.events).size !== value.events.length ||
      value.events.includes("messageCreate") !== value.listeners
    ) {
      throw new Error("Invalid event subscriptions");
    }
    registration.events = value.events;
  }
  if (value.services !== undefined) {
    if (
      !Array.isArray(value.services) ||
      value.services.length > 32 ||
      !value.services.every(
        (name: unknown) => typeof name === "string" && /^[A-Za-z][A-Za-z0-9_.-]{0,63}$/.test(name),
      ) ||
      new Set(value.services).size !== value.services.length
    ) {
      throw new Error("Invalid services");
    }
    registration.services = value.services.map((name) => String(name));
  }
  return registration;
}

export function parseActionSnapshot(value: unknown): ActionSnapshot {
  if (
    !object(value) ||
    !Object.keys(value).every((key) =>
      [
        "kind",
        "name",
        "userId",
        "channelId",
        "guildId",
        "args",
        "values",
        "fields",
        "options",
      ].includes(key),
    ) ||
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
  if (
    value.options !== undefined &&
    (kind !== "slash" ||
      !object(value.options) ||
      Object.keys(value.options).length > 25 ||
      !Object.entries(value.options).every(
        ([key, item]) =>
          /^[a-z0-9_-]{1,32}$/.test(key) &&
          (typeof item === "boolean" ||
            (typeof item === "number" && Number.isSafeInteger(item)) ||
            (typeof item === "string" && item.length <= 6000)),
      ))
  ) {
    throw new Error("Invalid slash options");
  }
  return {
    kind,
    name: value.name,
    userId: value.userId,
    channelId: value.channelId,
    guildId: value.guildId,
    args: value.args,
    values: value.values,
    fields: Object.fromEntries(Object.entries(value.fields)) as Record<string, string>,
    ...(value.options === undefined
      ? {}
      : {
          options: Object.fromEntries(Object.entries(value.options)) as Record<string, OptionValue>,
        }),
  };
}
