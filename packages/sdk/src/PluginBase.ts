export abstract class PluginBase {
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
