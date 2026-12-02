import { CommandManager } from "../command/CommandManager.js";
import { EventManager } from "../event/EventManager.js";
import type { ResourceOwner } from "../resource/ResourceRegistry.js";
import { TaskScheduler } from "../scheduler/TaskScheduler.js";
import { ServiceRegistry } from "../service/ServiceRegistry.js";

export class RuntimeServices {
  public readonly events = new EventManager();
  public readonly commands = new CommandManager();
  public readonly scheduler = new TaskScheduler();
  public readonly services = new ServiceRegistry();

  public revoke(owner: ResourceOwner): void {
    this.events.revoke(owner);
    this.commands.revoke(owner);
    this.scheduler.revoke(owner);
    this.services.revoke(owner);
  }
}
