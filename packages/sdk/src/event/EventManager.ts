import { getEventOptions } from "./Event.js";
import type { EventHandler, GatewayEvent } from "./Event.js";
import { Listener } from "./Listener.js";
import { EventType } from "./EventType.js";

interface Registration {
  readonly priority: number;
  readonly type: EventType;
  readonly handler: EventHandler;
}

export class EventManager {
  private readonly registrations: Registration[] = [];
  private readonly listeners = new Set<Listener>();
  private accepting = false;

  public registerListener(listener: Listener): void {
    if (!this.accepting || !(listener instanceof Listener) || this.listeners.has(listener)) {
      throw new Error("Listener registration is unavailable or duplicated");
    }

    const pending: Registration[] = [];
    const seen = new Set<string | symbol>();
    let prototype: object | null = Object.getPrototypeOf(listener);

    while (prototype && prototype !== Listener.prototype) {
      for (const key of Reflect.ownKeys(prototype)) {
        if (seen.has(key)) {
          continue;
        }

        seen.add(key);
        const descriptor = Object.getOwnPropertyDescriptor(prototype, key);
        const method: unknown = descriptor?.value;

        if (typeof method !== "function") {
          continue;
        }

        const options = getEventOptions(method);

        if (options) {
          pending.push({
            priority: options.priority ?? 0,
            type: options.type,
            handler: (method as EventHandler).bind(listener),
          });
        }
      }

      prototype = Object.getPrototypeOf(prototype);
    }

    if (pending.length === 0 || this.registrations.length + pending.length > 128) {
      throw new Error("Invalid listener or subscription limit exceeded");
    }

    this.listeners.add(listener);
    this.registrations.push(...pending);
    this.registrations.sort((a, b) => b.priority - a.priority);
  }

  /** @internal */
  public beginRegistration(): void {
    this.accepting = true;
  }

  /** @internal */
  public endRegistration(): void {
    this.accepting = false;
  }

  /** @internal */
  public hasListeners(): boolean {
    return this.registrations.some((entry) => entry.type === EventType.MessageCreate);
  }

  /** @internal */
  public getTypes(): EventType[] {
    return [...new Set(this.registrations.map((entry) => entry.type))];
  }

  /** @internal */
  public async dispatch(event: GatewayEvent): Promise<void> {
    for (const registration of this.registrations) {
      if (registration.type === event.getType()) {
        await registration.handler(event);
      }
    }
  }

  /** @internal */
  public clear(): void {
    this.accepting = false;
    this.listeners.clear();
    this.registrations.length = 0;
  }
}
