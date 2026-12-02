import { parseReply } from "@dison/protocol";
import type { EmbedPayload, ReplyPayload, ActionRowPayload } from "@dison/protocol";

/** Structural contract shared by DISON and discord.js builders. */
export interface JsonBuilder {
  toJSON(): unknown;
}

type EmbedInput = JsonBuilder | EmbedPayload;
type RowInput = JsonBuilder | ActionRowPayload;

export type MessageInput =
  | string
  | {
      content?: string;
      embeds?: readonly EmbedInput[];
      components?: readonly RowInput[];
    };

export function serializeBuilder(input: unknown): unknown {
  if (
    input &&
    typeof input === "object" &&
    "toJSON" in input &&
    typeof input.toJSON === "function"
  ) {
    // Match the JSON representation used by discord.js REST requests.
    return JSON.parse(JSON.stringify(input.toJSON())) as unknown;
  }
  return input;
}

export function normalizeMessage(input: MessageInput): ReplyPayload {
  if (typeof input === "string") {
    return parseReply(input);
  }
  return parseReply({
    ...input,
    ...(input.components ? { components: input.components.map(serializeBuilder) } : {}),
    ...(input.embeds ? { embeds: input.embeds.map(serializeBuilder) } : {}),
  });
}

export class MessageBuilder {
  private content?: string;
  private readonly rows: RowInput[] = [];
  private readonly embeds: EmbedInput[] = [];

  public setContent(content: string): this {
    this.content = content;
    return this;
  }

  public addEmbed(embed: EmbedInput): this {
    this.embeds.push(embed);
    return this;
  }

  public addRow(row: RowInput): this {
    this.rows.push(row);
    return this;
  }

  public build(): ReplyPayload {
    return normalizeMessage({
      ...(this.rows.length ? { components: this.rows } : {}),
      ...(this.content === undefined ? {} : { content: this.content }),
      ...(this.embeds.length === 0 ? {} : { embeds: this.embeds }),
    });
  }
}
