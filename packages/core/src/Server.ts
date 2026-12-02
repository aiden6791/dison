import { Bot } from "./discord/Bot.js";
import { resolve } from "node:path";

import { bootstrap } from "./bootstrap/bootstrap.js";
import { ConfigManager } from "./config/ConfigManager.js";
import type { CoreConfig } from "./config/ConfigManager.js";
import { Logger } from "./logger/Logger.js";
import { PluginLoader } from "./plugin/PluginLoader.js";
import { PluginManager } from "./plugin/PluginManager.js";
import { HealthMonitor } from "./diagnostics/HealthMonitor.js";
import { InstanceLock } from "./runtime/InstanceLock.js";

export type ServerState = "idle" | "starting" | "initialized" | "stopping" | "stopped" | "failed";

export class Server {
  private readonly health = new HealthMonitor();
  private state: ServerState = "idle";
  private config?: CoreConfig;
  private plugins?: PluginManager;
  private bot?: Bot;

  private readonly lock: InstanceLock;
  private readonly logger: Logger;
  private readonly configManager: ConfigManager;

  public constructor(
    private readonly root: string,
    secrets: readonly string[] = [],
    private readonly token?: string,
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

  public getPluginStates(): ReadonlyMap<string, string> {
    return this.plugins?.getStates() ?? new Map();
  }

  public getHealth() {
    return this.health.snapshot(this.state, this.getPluginStates());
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
      this.plugins = new PluginManager(
        this.logger,
        this.config.requestTimeoutMs,
        this.config.pluginGrants,
        undefined,
        { maxRestarts: this.config.maxRestarts, restartWindowMs: this.config.restartWindowMs },
      );

      const loader = new PluginLoader(resolve(this.root, "plugins"), {
        ...this.config.pluginFormats,
        cacheDirectory: resolve(this.root, "cache", "scripts"),
        archiveCacheDirectory: resolve(this.root, "cache", "archives"),
      });
      const manifests = await loader.discover(async (name) => {
        await this.logger.write("error", `Plugin rejected: ${name}`);
      });

      await this.plugins.load(manifests);
      if (this.token) {
        this.bot = new Bot(this.token, this.config.intents, this.plugins, this.logger);
        await this.bot.connect(this.config.startupTimeoutMs);
      }

      await this.plugins.enable();
      await this.bot?.syncCommands(this.config.commandGuildId);
      this.bot?.activate();

      await this.logger.write("info", "DISON runtime initialized");
      this.state = "initialized";
    } catch (error) {
      this.state = "failed";
      this.bot?.close();

      try {
        await this.plugins?.stop();
      } finally {
        await this.lock.release();
      }

      throw error;
    }
  }

  public async stop(): Promise<void> {
    if (this.state !== "initialized") {
      return;
    }

    this.state = "stopping";
    this.bot?.close();

    try {
      await this.plugins?.stop();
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
