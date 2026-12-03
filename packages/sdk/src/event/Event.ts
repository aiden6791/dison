import { EventType } from "./EventType.js";
import type { Listener } from "./Listener.js";
import type { MessageCreateEvent } from "./MessageCreateEvent.js";
import type {
  MessageDeleteEvent,
  GuildMemberAddEvent,
  GuildMemberRemoveEvent,
  GuildCreateEvent,
  GuildDeleteEvent,
  VoiceStateUpdateEvent,
  MessageReactionAddEvent,
  MessageReactionRemoveEvent,
  GuildMemberUpdateEvent,
  ChannelUpdateEvent,
} from "./GatewayEvents.js";

export interface EventMap {
  [EventType.MessageCreate]: MessageCreateEvent;
  [EventType.MessageDelete]: MessageDeleteEvent;
  [EventType.GuildMemberAdd]: GuildMemberAddEvent;
  [EventType.GuildMemberRemove]: GuildMemberRemoveEvent;
  [EventType.GuildCreate]: GuildCreateEvent;
  [EventType.GuildDelete]: GuildDeleteEvent;
  [EventType.VoiceStateUpdate]: VoiceStateUpdateEvent;
  [EventType.MessageReactionAdd]: MessageReactionAddEvent;
  [EventType.MessageReactionRemove]: MessageReactionRemoveEvent;
  [EventType.GuildMemberUpdate]: GuildMemberUpdateEvent;
  [EventType.ChannelUpdate]: ChannelUpdateEvent;
}

export interface EventOptions<T extends EventType = EventType> {
  readonly type: T;
  readonly priority?: number;
}

export type GatewayEvent = EventMap[EventType];
export type EventHandler = (event: GatewayEvent) => void | Promise<void>;
const metadata = new WeakMap<object, EventOptions>();

export function Event<T extends EventType>(options: EventOptions<T>) {
  if (
    !Object.values(EventType).includes(options.type) ||
    !Number.isSafeInteger(options.priority ?? 0)
  ) {
    throw new Error("Invalid event options");
  }

  return function <This extends Listener>(
    method: (this: This, event: EventMap[T]) => void | Promise<void>,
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
