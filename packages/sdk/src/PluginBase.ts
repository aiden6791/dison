import { ActionManager } from "./command/ActionManager.js";
import { EventManager } from "./event/EventManager.js";

export abstract class PluginBase {
  private readonly events = new EventManager();
  private readonly actions = new ActionManager();

  public getCommandManager(): ActionManager {
    return this.actions;
  }

  public getInteractionManager(): ActionManager {
    return this.actions;
  }

  public getEventManager(): EventManager {
    return this.events;
  }

  protected onLoad(): void | Promise<void> {}
  protected onEnable(): void | Promise<void> {}
  protected onDisable(): void | Promise<void> {}

  /** @internal Worker lifecycle entry point. */
  public async invokeLifecycle(phase: "load" | "enable" | "disable"): Promise<void> {
    switch (phase) {
      case "load":
        await this.onLoad();
        break;

      case "enable":
        this.events.beginRegistration();
        this.actions.beginRegistration();
        try {
          await this.onEnable();
        } catch (error) {
          this.events.clear();
          this.actions.clear();
          throw error;
        } finally {
          this.events.endRegistration();
          this.actions.endRegistration();
        }
        break;

      case "disable":
        try {
          await this.onDisable();
        } finally {
          this.events.clear();
          this.actions.clear();
        }
        break;
    }
  }
}
