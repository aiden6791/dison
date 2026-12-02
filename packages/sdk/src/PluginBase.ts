import type { MessageSnapshot } from "./MessageSnapshot.js";

export abstract class PluginBase {
  protected onMessage(_message: MessageSnapshot): string | null | Promise<string | null> {
    void _message;
    return null;
  }

  /** @internal */
  public async dispatchMessage(message: MessageSnapshot): Promise<string | null> {
    return this.onMessage(message);
  }

  protected onLoad(): void | Promise<void> {}
  protected onEnable(): void | Promise<void> {}
  protected onDisable(): void | Promise<void> {}

  /** @internal Worker lifecycle entry point. */
  public async invokeLifecycle(
    phase: "load" | "enable" | "disable",
  ): Promise<void> {
    switch (phase) {
      case "load":
        await this.onLoad();
        break;
      case "enable":
        await this.onEnable();
        break;
      case "disable":
        await this.onDisable();
        break;
    }
  }
}
