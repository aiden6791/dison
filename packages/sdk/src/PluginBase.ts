import { EventManager } from "./event/EventManager.js";

export abstract class PluginBase {
  private readonly events = new EventManager();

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
        try {
          await this.onEnable();
        } catch (error) {
          this.events.clear();
          throw error;
        } finally {
          this.events.endRegistration();
        }
        break;

      case "disable":
        try {
          await this.onDisable();
        } finally {
          this.events.clear();
        }
        break;
    }
  }
}
