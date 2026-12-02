import { parseEmbed } from "@dison/protocol";
import type { EmbedPayload } from "@dison/protocol";

export class EmbedBuilder {
  private readonly data: EmbedPayload = {};

  public setTitle(title: string): this {
    this.data.title = title;
    return this;
  }

  public setDescription(description: string): this {
    this.data.description = description;
    return this;
  }

  public setColor(color: number): this {
    this.data.color = color;
    return this;
  }

  public addField(name: string, value: string, inline = false): this {
    this.data.fields ??= [];
    this.data.fields.push({ name, value, inline });
    return this;
  }

  public setFooter(text: string): this {
    this.data.footer = { text };
    return this;
  }

  public setTimestamp(date: Date = new Date()): this {
    this.data.timestamp = date.toISOString();
    return this;
  }

  public toJSON(): EmbedPayload {
    return parseEmbed(this.data);
  }
}
