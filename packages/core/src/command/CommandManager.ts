import { parseActionDefinition } from "@dison/protocol";
import type { ActionDefinition, ActionKind } from "@dison/protocol";

import { ResourceRegistry } from "../resource/ResourceRegistry.js";
import type { ResourceOwner } from "../resource/ResourceRegistry.js";

export class CommandManager {
  private readonly actions = new ResourceRegistry<ActionDefinition>();

  public registerAll(owner: ResourceOwner, definitions: readonly ActionDefinition[]): void {
    const pending = new Map<string, ActionDefinition>();
    for (const input of definitions) {
      const definition = parseActionDefinition(input);
      const key = definition.kind + ":" + definition.name;
      if (pending.has(key) || this.actions.get(key)) {
        throw new Error("Action already registered");
      }
      pending.set(key, definition);
    }
    if (this.actions.values().length + pending.size > 256) {
      throw new Error("Core action limit exceeded");
    }
    for (const [key, definition] of pending) {
      this.actions.register(owner, key, definition);
    }
  }

  public find(
    kind: ActionKind,
    name: string,
  ): { owner: ResourceOwner; value: ActionDefinition } | undefined {
    return this.actions.get(kind + ":" + name);
  }

  public definitions(): ActionDefinition[] {
    return this.actions.values().map(({ value }) => ({ ...value }));
  }

  public revoke(owner: ResourceOwner): void {
    this.actions.revoke(owner);
  }
}
