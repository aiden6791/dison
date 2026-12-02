import { parseReply } from "@dison/protocol";
import type { EmbedPayload, ReplyPayload, ActionRowPayload } from "@dison/protocol";

import { ActionRowBuilder } from "../component/Builders.js";
import { EmbedBuilder } from "./EmbedBuilder.js";

export type MessageInput =
  | string
  | {
      content?: string;
      embeds?: readonly (EmbedBuilder | EmbedPayload)[];
      components?: readonly (ActionRowBuilder | ActionRowPayload)[];
    };

export function normalizeMessage(input: MessageInput): ReplyPayload {
  if (typeof input === "string") {
    return parseReply(input);
  }
  return parseReply({
    ...input,
    ...(input.components
      ? {
          components: input.components.map((row) =>
            row instanceof ActionRowBuilder ? row.toJSON() : row,
          ),
        }
      : {}),
    ...(input.embeds
      ? {
          embeds: input.embeds.map((embed) =>
            embed instanceof EmbedBuilder ? embed.toJSON() : embed,
          ),
        }
      : {}),
  });
}

export class MessageBuilder {
  private content?: string;
  private readonly rows: (ActionRowBuilder | ActionRowPayload)[] = [];
  private readonly embeds: (EmbedBuilder | EmbedPayload)[] = [];

  public setContent(content: string): this {
    this.content = content;
    return this;
  }

  public addEmbed(embed: EmbedBuilder | EmbedPayload): this {
    this.embeds.push(embed);
    return this;
  }

  public addRow(row: ActionRowBuilder | ActionRowPayload): this {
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
