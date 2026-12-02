import { bootstrap } from "./bootstrap/bootstrap.js";
import { ConfigManager } from "./config/ConfigManager.js";
import type { CoreConfig } from "./config/ConfigManager.js";
import { Logger } from "./logger/Logger.js";
import { InstanceLock } from "./runtime/InstanceLock.js";

export type ServerState =
  | "idle"
  | "starting"
  | "initialized"
  | "stopping"
  | "stopped"
  | "failed";

export class Server {
  private state: ServerState = "idle";
  private config?: CoreConfig;

  private readonly lock: InstanceLock;
  private readonly logger: Logger;
  private readonly configManager: ConfigManager;

  public constructor(
    private readonly root: string,
    secrets: readonly string[] = [],
  ) {
    this.lock = new InstanceLock(root);
    this.logger = new Logger(root, secrets);
    this.configManager = new ConfigManager(root);
  }

  public getState(): ServerState {
    return this.state;
  }

  public getConfig(): CoreConfig | undefined {
    return this.config ? structuredClone(this.config) : undefined;
  }

  public async start(): Promise<void> {
    if (this.state !== "idle" && this.state !== "stopped") {
      throw new Error("Invalid start state");
    }

    this.state = "starting";

    try {
      await bootstrap(this.root);
      await this.lock.acquire();

      this.config = await this.configManager.load();

      await this.logger.write(
        "info",
        "DISON Core initialized; Discord and plugin runtime not started",
      );

      this.state = "initialized";
    } catch (error) {
      this.state = "failed";
      await this.lock.release();

      throw error;
    }
  }

  public async stop(): Promise<void> {
    if (this.state !== "initialized") {
      return;
    }

    this.state = "stopping";

    try {
      await this.logger.write("info", "DISON Core stopped");
    } finally {
      try {
        await this.lock.release();
        this.state = "stopped";
      } catch (error) {
        this.state = "failed";
        throw error;
      }
    }
  }
}
