import { EventType } from "./EventType.js";
import type { Listener } from "./Listener.js";
import type { MessageCreateEvent } from "./MessageCreateEvent.js";

export interface EventOptions {
  readonly type: EventType;
  readonly priority?: number;
}

export type MessageHandler = (event: MessageCreateEvent) => void | Promise<void>;

const metadata = new WeakMap<object, EventOptions>();

export function Event(options: EventOptions) {
  if (options.type !== EventType.MessageCreate ||
      !Number.isSafeInteger(options.priority ?? 0)) {
    throw new Error("Invalid event options");
  }

  return function <This extends Listener>(
    method: (this: This, event: MessageCreateEvent) => void | Promise<void>,
    context: ClassMethodDecoratorContext<This, typeof method>,
  ): void {
    if (context.static || context.private) {
      throw new Error("Event handlers must be public instance methods");
    }

    metadata.set(method, { ...options });
  };
}

/** @internal */
export function getEventOptions(method: object): EventOptions | undefined {
  return metadata.get(method);
}
