import { parseReply } from "@dison/protocol";
import type { EmbedPayload, ReplyPayload } from "@dison/protocol";

import { EmbedBuilder } from "./EmbedBuilder.js";

export type MessageInput =
  | string
  | {
      content?: string;
      embeds?: readonly (EmbedBuilder | EmbedPayload)[];
    };

export function normalizeMessage(input: MessageInput): ReplyPayload {
  if (typeof input === "string") {
    return parseReply(input);
  }
  return parseReply({
    ...input,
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
  private readonly embeds: (EmbedBuilder | EmbedPayload)[] = [];

  public setContent(content: string): this {
    this.content = content;
    return this;
  }

  public addEmbed(embed: EmbedBuilder | EmbedPayload): this {
    this.embeds.push(embed);
    return this;
  }

  public build(): ReplyPayload {
    return normalizeMessage({
      ...(this.content === undefined ? {} : { content: this.content }),
      ...(this.embeds.length === 0 ? {} : { embeds: this.embeds }),
    });
  }
}
