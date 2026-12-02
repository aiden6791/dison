import { EventType } from "./EventType.js";
import { Message } from "../message/Message.js";

export class MessageCreateEvent {
  public constructor(private readonly message: Message) {}

  public getType(): EventType.MessageCreate {
    return EventType.MessageCreate;
  }

  public getMessage(): Message {
    return this.message;
  }
}
