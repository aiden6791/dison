import { resolve } from "node:path";

import { bootstrap } from "./bootstrap/bootstrap.js";
import { ConfigManager } from "./config/ConfigManager.js";
import type { CoreConfig } from "./config/ConfigManager.js";
import { HealthMonitor } from "./diagnostics/HealthMonitor.js";
import { Bot } from "./discord/Bot.js";
import { Logger } from "./logger/Logger.js";
import { DisabledPlugins, pluginKey } from "./plugin/DisabledPlugins.js";
import { PluginLoader } from "./plugin/PluginLoader.js";
import { PluginManager } from "./plugin/PluginManager.js";
import { InstanceLock } from "./runtime/InstanceLock.js";

export type ServerState = "idle" | "starting" | "initialized" | "stopping" | "stopped" | "failed";

export class Server {
  private readonly health = new HealthMonitor();
  private state: ServerState = "idle";
  private config?: CoreConfig;
  private plugins?: PluginManager;
  private bot?: Bot;
  private reloadTask?: Promise<Record<string, string>>;
  private readonly disabledPolicy: DisabledPlugins;
  private shutdownTask?: Promise<void>;

  private readonly lock: InstanceLock;
  private readonly logger: Logger;
  private readonly configManager: ConfigManager;

  public constructor(
    private readonly root: string,
    secrets: readonly string[] = [],
    private readonly token?: string,
  ) {
    this.lock = new InstanceLock(root);
    this.disabledPolicy = new DisabledPlugins(root);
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
    return {
      ...this.health.snapshot(this.state, this.getPluginStates()),
      reloading: this.reloadTask !== undefined,
      storage: this.plugins?.getStorageHealth(),
      details: this.plugins?.getDetails() ?? [],
    };
  }

  private async createManager(config: CoreConfig): Promise<PluginManager> {
    const manager = new PluginManager(
      this.logger,
      config.requestTimeoutMs,
      config.pluginGrants,
      undefined,
      {
        maxRestarts: config.maxRestarts,
        restartWindowMs: config.restartWindowMs,
      },
    );
    manager.setDataRoot(resolve(this.root, "plugin-data"), config.storage);
    manager.setBackgroundChannels(config.backgroundChannels);
    manager.setDisabled(await this.disabledPolicy.read());
    return manager;
  }

  private createLoader(config: CoreConfig): PluginLoader {
    return new PluginLoader(resolve(this.root, "plugins"), {
      ...config.pluginFormats,
      cacheDirectory: resolve(this.root, "cache", "scripts"),
      archiveCacheDirectory: resolve(this.root, "cache", "archives"),
    });
  }

  public async start(): Promise<void> {
    if (this.state !== "idle" && this.state !== "stopped") {
      throw new Error("Invalid start state");
    }

    this.state = "starting";
    this.shutdownTask = undefined;
    this.bot = undefined;

    try {
      await bootstrap(this.root);
      await this.lock.acquire();

      this.config = await this.configManager.load();
      this.plugins = await this.createManager(this.config);

      const manifests = await this.createLoader(this.config).discover(async (name) => {
        await this.logger.write("error", "Plugin rejected: " + name);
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
        await this.plugins?.stop(this.config?.shutdownTimeoutMs);
      } finally {
        await this.lock.release();
      }

      throw error;
    }
  }

  public async reloadPlugins(): Promise<Record<string, string>> {
    if (this.state !== "initialized" || this.reloadTask || !this.config || !this.plugins) {
      throw new Error("Core is not available for reload");
    }
    const task = this.performReload(this.config, this.plugins);
    this.reloadTask = task;
    try {
      return await task;
    } finally {
      this.reloadTask = undefined;
    }
  }

  public async managePlugin(
    operation: "enable" | "disable" | "reload",
    name: string,
  ): Promise<Record<string, string>> {
    if (this.state !== "initialized" || this.reloadTask || !this.config || !this.plugins) {
      throw new Error("Core is not available for management");
    }
    const key = pluginKey(name);
    const config = this.config;
    const manager = this.plugins;
    const task = (async () => {
      let replacement;
      if (operation === "reload") {
        const manifests = await this.createLoader(config).discover(async () => {
          throw new Error("Reload preflight failed");
        });
        replacement = manifests.find((manifest) => manifest.name.toLowerCase() === key);
        if (!replacement) {
          throw new Error("Reload source missing");
        }
      }
      if (this.state !== "initialized") {
        throw new Error("Core stopping");
      }
      this.bot?.suspend();
      try {
        await manager.manage(
          operation,
          key,
          replacement,
          (names) => this.disabledPolicy.write(names),
          config.shutdownTimeoutMs,
        );
        await this.bot?.syncCommands(config.commandGuildId);
        await this.logger.write("info", "Plugin " + operation + ": " + key);
        return Object.fromEntries(manager.getStates());
      } finally {
        if (this.state === "initialized") {
          this.bot?.activate();
        }
      }
    })();
    this.reloadTask = task;
    try {
      return await task;
    } finally {
      this.reloadTask = undefined;
    }
  }

  private async performReload(
    config: CoreConfig,
    old: PluginManager,
  ): Promise<Record<string, string>> {
    let invalid = false;
    const manifests = await this.createLoader(config).discover(async (name) => {
      invalid = true;
      await this.logger.write("error", "Reload rejected plugin: " + name);
    });
    if (invalid || this.state !== "initialized") {
      throw new Error("Reload preflight failed; old generation retained");
    }

    const next = await this.createManager(config);
    this.bot?.suspend();
    await old.stop(config.shutdownTimeoutMs);
    if (this.state !== "initialized") {
      throw new Error("Core is stopping");
    }

    this.plugins = next;
    this.bot?.replacePlugins(next);

    try {
      await next.load(manifests);
      await next.enable();
      if (this.state !== "initialized") {
        throw new Error("Core is stopping");
      }
      await this.bot?.syncCommands(config.commandGuildId);
      if (
        [...next.getStates().values()].some(
          (state) => state === "failed" || state === "quarantined",
        )
      ) {
        throw new Error("Reload completed with failed plugins");
      }
      await this.logger.write("info", "DISON plugins reloaded");
      return Object.fromEntries(next.getStates());
    } finally {
      if (this.state === "initialized") {
        this.bot?.activate();
      }
    }
  }

  public stop(): Promise<void> {
    if (this.shutdownTask) {
      return this.shutdownTask;
    }
    if (this.state !== "initialized") {
      return Promise.resolve();
    }
    this.state = "stopping";
    this.bot?.suspend();
    this.shutdownTask = this.performStop();
    return this.shutdownTask;
  }

  private async performStop(): Promise<void> {
    try {
      await this.reloadTask?.catch(() => {});
      await this.plugins?.stop(this.config?.shutdownTimeoutMs);
      await this.logger.write("info", "DISON Core stopped");
    } finally {
      this.bot?.close();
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
