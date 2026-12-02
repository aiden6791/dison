import type { Json } from "@dison/protocol";

import { ResourceRegistry } from "../resource/ResourceRegistry.js";
import type { ResourceOwner } from "../resource/ResourceRegistry.js";

export class CommandManager {
  private readonly commands = new ResourceRegistry<string>();

  public register(owner: ResourceOwner, name: string, handler: string): void {
    if (!/^[a-z0-9_-]{1,32}$/.test(name)) {
      throw new Error("Invalid command name");
    }

    this.commands.register(owner, name, handler);
  }

  public async dispatch(
    name: string,
    payload: Json,
    invoke: (owner: ResourceOwner, handler: string, payload: Json) => Promise<Json>,
  ): Promise<Json> {
    const command = this.commands.get(name);

    if (!command) {
      throw new Error("Unknown command");
    }

    return invoke(command.owner, command.value, payload);
  }

  public revoke(owner: ResourceOwner): void {
    this.commands.revoke(owner);
  }
}
