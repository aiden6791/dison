import type { ActionDefinition } from "@dison/protocol";

import type { ActionContext } from "./ActionContext.js";
import { Command, InteractionHandler } from "./Command.js";

type Handler = Command | InteractionHandler;

export class ActionManager {
  private readonly handlers = new Map<string, Handler>();
  private accepting = false;

  public registerAll(handlers: readonly Handler[]): void {
    if (!this.accepting || this.handlers.size + handlers.length > 64) {
      throw new Error("Action registration unavailable or limit exceeded");
    }

    const pending = new Map<string, Handler>();
    for (const handler of handlers) {
      if (!(handler instanceof Command) && !(handler instanceof InteractionHandler)) {
        throw new Error("Invalid action handler");
      }
      const definition = handler.getDefinition();
      const key = definition.kind + ":" + definition.name;
      if (this.handlers.has(key) || pending.has(key)) {
        throw new Error("Duplicate action");
      }
      pending.set(key, handler);
    }
    for (const [key, handler] of pending) {
      this.handlers.set(key, handler);
    }
  }

  public register(handler: Handler): void {
    this.registerAll([handler]);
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
  public definitions(): ActionDefinition[] {
    return [...this.handlers.values()].map((handler) => handler.getDefinition());
  }

  /** @internal */
  public async dispatch(context: ActionContext): Promise<void> {
    const kind = context.getKind();
    const key =
      (kind === "message" || kind === "slash" || kind === "autocomplete" ? "command" : kind) +
      ":" +
      context.getName();
    const handler = this.handlers.get(key);
    if (!handler) {
      throw new Error("Unknown action");
    }
    if (kind === "autocomplete") {
      if (!(handler instanceof Command)) {
        throw new Error("Unknown autocomplete command");
      }
      await handler.autocomplete(context);
      return;
    }
    await handler.execute(context);
  }

  /** @internal */
  public clear(): void {
    this.accepting = false;
    this.handlers.clear();
  }
}
