import type { ActionSnapshot, OptionValue, ReplyPayload, ModalPayload } from "@dison/protocol";

import { ModalBuilder } from "../component/Builders.js";
import { parseModal } from "@dison/protocol";
import { normalizeMessage } from "../message/MessageBuilder.js";
import type { MessageInput } from "../message/MessageBuilder.js";

export class ActionContext {
  public constructor(
    private readonly snapshot: ActionSnapshot,
    private readonly sendReply: (content: ReplyPayload) => Promise<void>,
    private readonly sendModal?: (modal: ModalPayload) => Promise<void>,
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

  public async showModal(modal: ModalBuilder): Promise<void> {
    if (!this.sendModal || this.snapshot.kind === "message" || this.snapshot.kind === "modal") {
      throw new Error("Modal response unavailable");
    }
    await this.sendModal(parseModal(modal.toJSON()));
  }

  public async reply(content: MessageInput): Promise<void> {
    await this.sendReply(normalizeMessage(content));
  }
}
