import type { ActionSnapshot, OptionValue, ReplyPayload, ModalPayload } from "@dison/protocol";

import { parseModal } from "@dison/protocol";
import { normalizeMessage, serializeBuilder } from "../message/MessageBuilder.js";
import type { JsonBuilder, MessageInput } from "../message/MessageBuilder.js";

export interface InteractionResponse {
  defer(): Promise<void>;
  edit(content: ReplyPayload): Promise<void>;
  followUp(content: ReplyPayload): Promise<void>;
}

export class ActionContext {
  public constructor(
    private readonly snapshot: ActionSnapshot,
    private readonly sendReply: (content: ReplyPayload) => Promise<void>,
    private readonly sendModal?: (modal: ModalPayload) => Promise<void>,
    private readonly response?: InteractionResponse,
  ) {}

  public getKind(): ActionSnapshot["kind"] {
    return this.snapshot.kind;
  }

  public getName(): string {
    return this.snapshot.name;
  }

  public getUserId(): string {
    return this.snapshot.userId;
  }

  public getChannelId(): string {
    return this.snapshot.channelId;
  }

  public getGuildId(): string | null {
    return this.snapshot.guildId;
  }

  public getOption(name: string): OptionValue | null {
    const options = this.snapshot.options;
    return options && Object.hasOwn(options, name) ? (options[name] ?? null) : null;
  }

  public getArgs(): readonly string[] {
    return [...this.snapshot.args];
  }

  public getValues(): readonly string[] {
    return [...this.snapshot.values];
  }

  public getField(id: string): string | null {
    return Object.hasOwn(this.snapshot.fields, id) ? (this.snapshot.fields[id] ?? null) : null;
  }

  public async showModal(modal: JsonBuilder): Promise<void> {
    if (!this.sendModal || this.snapshot.kind === "message" || this.snapshot.kind === "modal") {
      throw new Error("Modal response unavailable");
    }
    await this.sendModal(parseModal(serializeBuilder(modal)));
  }

  public async defer(): Promise<void> {
    if (!this.response || this.snapshot.kind === "message") {
      throw new Error("Interaction response unavailable");
    }
    await this.response.defer();
  }

  public async editReply(content: MessageInput): Promise<void> {
    if (!this.response || this.snapshot.kind === "message") {
      throw new Error("Interaction response unavailable");
    }
    await this.response.edit(normalizeMessage(content));
  }

  public async followUp(content: MessageInput): Promise<void> {
    if (!this.response || this.snapshot.kind === "message") {
      throw new Error("Interaction response unavailable");
    }
    await this.response.followUp(normalizeMessage(content));
  }

  public async reply(content: MessageInput): Promise<void> {
    await this.sendReply(normalizeMessage(content));
  }
}
