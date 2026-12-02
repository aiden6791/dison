import { Message } from "../message/Message.js";

export class MessageCreateEvent {
  public constructor(private readonly message: Message) {}

  public getMessage(): Message {
    return this.message;
  }
}
