import type { Json } from "@dison/protocol";

import { ResourceRegistry } from "../resource/ResourceRegistry.js";
import type { ResourceOwner } from "../resource/ResourceRegistry.js";

interface Subscription {
  readonly event: string;
  readonly handler: string;
  readonly priority: number;
}

export class EventManager {
  private readonly subscriptions = new ResourceRegistry<Subscription>();

  public register(owner: ResourceOwner, subscription: Subscription): void {
    this.subscriptions.register(owner, `${owner.generation}:${subscription.handler}`, subscription);
  }

  public async dispatch(
    event: string,
    payload: Json,
    invoke: (owner: ResourceOwner, handler: string, payload: Json) => Promise<void>,
  ): Promise<PromiseSettledResult<void>[]> {
    const subscriptions = this.subscriptions
      .values()
      .filter(({ value }) => value.event === event)
      .sort((a, b) => b.value.priority - a.value.priority);

    return Promise.allSettled(
      subscriptions.map(({ owner, value }) => invoke(owner, value.handler, payload)),
    );
  }

  public eventsFor(owner: ResourceOwner): string[] {
    return this.subscriptions
      .values()
      .filter((entry) => entry.owner.generation === owner.generation)
      .map((entry) => entry.value.event)
      .sort();
  }

  public revoke(owner: ResourceOwner): void {
    this.subscriptions.revoke(owner);
  }
}
