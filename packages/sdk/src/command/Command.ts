import { parseActionDefinition } from "@dison/protocol";
import type { ActionDefinition, CommandOption } from "@dison/protocol";

import type { ActionContext } from "./ActionContext.js";

export abstract class Command {
  private readonly definition: ActionDefinition;

  public constructor(
    name: string,
    description: string,
    options?: readonly CommandOption[],
    opensModal = false,
  ) {
    this.definition = parseActionDefinition({
      kind: "command",
      name,
      description,
      ...(options ? { options } : {}),
      ...(opensModal ? { opensModal: true } : {}),
    });
  }

  public getDefinition(): ActionDefinition {
    return structuredClone(this.definition);
  }

  public abstract execute(context: ActionContext): void | Promise<void>;
}

export abstract class InteractionHandler {
  private readonly definition: ActionDefinition;

  public constructor(kind: "button" | "select" | "modal", customId: string, opensModal = false) {
    this.definition = parseActionDefinition({
      kind,
      name: customId,
      description: "",
      ...(opensModal ? { opensModal: true } : {}),
    });
  }

  public getDefinition(): ActionDefinition {
    return structuredClone(this.definition);
  }

  public abstract execute(context: ActionContext): void | Promise<void>;
}
