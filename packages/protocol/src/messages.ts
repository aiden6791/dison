import { parseActionRows } from "./components.js";
import type { ActionRowPayload } from "./components.js";

export type EmbedPayload = {
  title?: string;
  description?: string;
  color?: number;
  fields?: { name: string; value: string; inline: boolean }[];
  footer?: { text: string };
  timestamp?: string;
};
export type ReplyPayload =
  | string
  | { content?: string; embeds?: EmbedPayload[]; components?: ActionRowPayload[] };

function record(value: unknown): value is Record<string, unknown> {
  return (
    value !== null &&
    typeof value === "object" &&
    !Array.isArray(value) &&
    (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null)
  );
}

function keys(value: Record<string, unknown>, allowed: string[]): boolean {
  return Object.keys(value).every((key) => allowed.includes(key));
}

function text(value: unknown, max: number): value is string {
  return typeof value === "string" && value.trim().length > 0 && value.length <= max;
}

export function parseEmbed(value: unknown): EmbedPayload {
  if (
    !record(value) ||
    !keys(value, ["title", "description", "color", "fields", "footer", "timestamp"])
  ) {
    throw new Error("Invalid embed");
  }
  const result: EmbedPayload = {};
  if (value.title !== undefined) {
    if (!text(value.title, 256)) {
      throw new Error("Invalid embed title");
    }
    result.title = value.title;
  }
  if (value.description !== undefined) {
    if (!text(value.description, 4096)) {
      throw new Error("Invalid embed description");
    }
    result.description = value.description;
  }
  if (value.color !== undefined) {
    if (
      typeof value.color !== "number" ||
      !Number.isInteger(value.color) ||
      value.color < 0 ||
      value.color > 0xffffff
    ) {
      throw new Error("Invalid embed color");
    }
    result.color = value.color;
  }
  if (value.fields !== undefined) {
    if (!Array.isArray(value.fields) || value.fields.length > 25) {
      throw new Error("Invalid embed fields");
    }
    result.fields = value.fields.map((field: unknown) => {
      if (
        !record(field) ||
        !keys(field, ["name", "value", "inline"]) ||
        !text(field.name, 256) ||
        !text(field.value, 1024) ||
        (field.inline !== undefined && typeof field.inline !== "boolean")
      ) {
        throw new Error("Invalid embed field");
      }
      return { name: field.name, value: field.value, inline: field.inline ?? false };
    });
  }
  if (value.footer !== undefined) {
    if (!record(value.footer) || !keys(value.footer, ["text"]) || !text(value.footer.text, 2048)) {
      throw new Error("Invalid embed footer");
    }
    result.footer = { text: value.footer.text };
  }
  if (value.timestamp !== undefined) {
    if (
      typeof value.timestamp !== "string" ||
      !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value.timestamp) ||
      !Number.isFinite(Date.parse(value.timestamp)) ||
      new Date(value.timestamp).toISOString() !== value.timestamp
    ) {
      throw new Error("Invalid embed timestamp");
    }
    result.timestamp = value.timestamp;
  }
  if (!result.title && !result.description && !result.fields?.length && !result.footer) {
    throw new Error("Empty embed");
  }
  return result;
}

export function parseReply(value: unknown): ReplyPayload {
  if (typeof value === "string") {
    if (!text(value, 2000)) {
      throw new Error("Invalid reply text");
    }
    return value;
  }
  if (!record(value) || !keys(value, ["content", "embeds", "components"])) {
    throw new Error("Invalid reply payload");
  }
  const result: Exclude<ReplyPayload, string> = {};
  if (value.content !== undefined) {
    if (!text(value.content, 2000)) {
      throw new Error("Invalid reply content");
    }
    result.content = value.content;
  }
  if (value.embeds !== undefined) {
    if (!Array.isArray(value.embeds) || value.embeds.length < 1 || value.embeds.length > 10) {
      throw new Error("Invalid embed count");
    }
    result.embeds = value.embeds.map(parseEmbed);
    const total = result.embeds.reduce(
      (sum, embed) =>
        sum +
        (embed.title?.length ?? 0) +
        (embed.description?.length ?? 0) +
        (embed.footer?.text.length ?? 0) +
        (embed.fields ?? []).reduce(
          (count, field) => count + field.name.length + field.value.length,
          0,
        ),
      0,
    );
    if (total > 6000) {
      throw new Error("Embed text limit exceeded");
    }
  }
  if (value.components !== undefined) {
    result.components = parseActionRows(value.components);
  }
  if (!result.content && !result.embeds?.length && !result.components?.length) {
    throw new Error("Empty reply");
  }
  return result;
}
