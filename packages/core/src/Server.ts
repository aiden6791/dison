import { realpath } from "node:fs/promises";
import { resolve } from "node:path";

import { bootstrap } from "./bootstrap/bootstrap.js";
import { ConfigManager } from "./config/ConfigManager.js";
import type { CoreConfig } from "./config/ConfigManager.js";
import { HealthMonitor } from "./diagnostics/HealthMonitor.js";
import { Bot } from "./discord/Bot.js";
import { Logger } from "./logger/Logger.js";
import { DisabledPlugins, pluginKey } from "./plugin/DisabledPlugins.js";
import { PluginLoader } from "./plugin/PluginLoader.js";
import { PluginManager, tokenKey } from "./plugin/PluginManager.js";
import { InstanceLock } from "./runtime/InstanceLock.js";
import { StartupError, describeError } from "./runtime/errors.js";

export type ServerState = "idle" | "starting" | "initialized" | "stopping" | "stopped" | "failed";

function tokenVariable(key: string): string {
  return key ? "DISCORD_TOKEN_" + key.toUpperCase() : "DISCORD_TOKEN";
}

export class Server {
  private readonly health = new HealthMonitor();
  private state: ServerState = "idle";
  private config?: CoreConfig;
  private plugins?: PluginManager;
  private bots: Bot[] = [];
  /** Bot key to token; the default bot is "". */
  private readonly tokens = new Map<string, string>();
  private readonly pluginBots = new Map<string, string>();
  private reloadTask?: Promise<Record<string, string>>;
  private readonly disabledPolicy: DisabledPlugins;
  private shutdownTask?: Promise<void>;

  private readonly lock: InstanceLock;
  private readonly logger: Logger;
  private readonly configManager: ConfigManager;

  public constructor(
    private readonly root: string,
    secrets: readonly string[] = [],
    token?: string,
    pluginTokens: Readonly<Record<string, string>> = {},
  ) {
    if (token) {
      this.tokens.set("", token);
    }
    for (const [name, value] of Object.entries(pluginTokens)) {
      // Plugins sharing a token share one connection, so nothing is delivered twice.
      const shared = [...this.tokens].find(([, existing]) => existing === value)?.[0];
      this.pluginBots.set(tokenKey(name), shared ?? tokenKey(name));
      if (shared === undefined) {
        this.tokens.set(tokenKey(name), value);
      }
    }
    this.lock = new InstanceLock(root);
    this.disabledPolicy = new DisabledPlugins(root);
    this.logger = new Logger(root, [...secrets, ...this.tokens.values()]);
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
    // Canonical path, like plugin roots: resource checks reject non-canonical directories,
    // and an operator root under a symlink (macOS /var -> /private/var) would otherwise fail.
    manager.setDataRoot(await realpath(resolve(this.root, "plugin-data")), config.storage);
    manager.setBots(this.pluginBots);
    manager.setBackgroundChannels(config.backgroundChannels);
    manager.setVoiceChannels(config.voiceChannels);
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
    this.bots = [];

    try {
      await bootstrap(this.root);
      await this.lock.acquire();

      this.config = await this.configManager.load();
      this.plugins = await this.createManager(this.config);

      const manifests = await this.createLoader(this.config).discover(async (name, error) => {
        await this.logger.write("error", `Plugin rejected: ${name}: ${describeError(error)}`);
      });

      await this.plugins.load(manifests);
      if (this.tokens.size > 0) {
        await this.connectBots(this.config, this.plugins, manifests);
      }

      await this.plugins.enable();
      await this.syncCommands(this.config.commandGuildId);
      this.bots.forEach((bot) => bot.activate());

      await this.logger.write("info", "DISON runtime initialized");
      this.state = "initialized";
    } catch (error) {
      this.state = "failed";
      this.bots.forEach((bot) => bot.close());

      try {
        await this.plugins?.stop(this.config?.shutdownTimeoutMs);
      } finally {
        await this.lock.release();
      }

      throw error;
    }
  }

  private async connectBots(
    config: CoreConfig,
    plugins: PluginManager,
    manifests: readonly { readonly name: string }[],
  ): Promise<void> {
    const installed = new Set(manifests.map(({ name }) => tokenKey(name)));
    for (const name of this.pluginBots.keys()) {
      if (!installed.has(name)) {
        await this.logger.write("warn", `${tokenVariable(name)}: no plugin with this name`);
      }
    }
    for (const { name } of manifests) {
      if (!this.tokens.has(plugins.getBot(name))) {
        await this.logger.write(
          "warn",
          `${name} has no bot; set DISCORD_TOKEN or ${tokenVariable(tokenKey(name))}`,
        );
      }
    }
    for (const [key, token] of this.tokens) {
      const bot = new Bot(token, config.intents, plugins, this.logger, key);
      this.bots.push(bot);
      try {
        await bot.connect(config.startupTimeoutMs);
      } catch (error) {
        const reason = `${tokenVariable(key)}: ${describeError(error)}`;
        await this.logger.write("error", reason);
        throw new StartupError(reason);
      }
    }
  }

  /** A bot missing from the guild must not take the other bots down. */
  private async syncCommands(guildId?: string): Promise<void> {
    const keys = [...this.tokens.keys()];
    for (const [index, bot] of this.bots.entries()) {
      try {
        await bot.syncCommands(guildId);
      } catch {
        await this.logger.write(
          "warn",
          `${tokenVariable(keys[index] ?? "")}: slash commands not registered; invite it to the guild first`,
        );
      }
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
      this.bots.forEach((bot) => bot.suspend());
      try {
        await manager.manage(
          operation,
          key,
          replacement,
          (names) => this.disabledPolicy.write(names),
          config.shutdownTimeoutMs,
        );
        await this.syncCommands(config.commandGuildId);
        await this.logger.write("info", "Plugin " + operation + ": " + key);
        return Object.fromEntries(manager.getStates());
      } finally {
        if (this.state === "initialized") {
          this.bots.forEach((bot) => bot.activate());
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
    const manifests = await this.createLoader(config).discover(async (name, error) => {
      invalid = true;
      await this.logger.write("error", `Reload rejected plugin: ${name}: ${describeError(error)}`);
    });
    if (invalid || this.state !== "initialized") {
      throw new Error("Reload preflight failed; old generation retained");
    }

    const next = await this.createManager(config);
    this.bots.forEach((bot) => bot.suspend());
    await old.stop(config.shutdownTimeoutMs);
    if (this.state !== "initialized") {
      throw new Error("Core is stopping");
    }

    this.plugins = next;
    this.bots.forEach((bot) => bot.replacePlugins(next));

    try {
      await next.load(manifests);
      await next.enable();
      if (this.state !== "initialized") {
        throw new Error("Core is stopping");
      }
      await this.syncCommands(config.commandGuildId);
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
        this.bots.forEach((bot) => bot.activate());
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
    this.bots.forEach((bot) => bot.suspend());
    this.shutdownTask = this.performStop();
    return this.shutdownTask;
  }

  private async performStop(): Promise<void> {
    try {
      await this.reloadTask?.catch(() => {});
      await this.plugins?.stop(this.config?.shutdownTimeoutMs);
      await this.logger.write("info", "DISON Core stopped");
    } finally {
      this.bots.forEach((bot) => bot.close());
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
