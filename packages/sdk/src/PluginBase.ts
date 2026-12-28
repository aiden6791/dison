import type { Json, Params } from "@dison/protocol";

import { TaskScheduler } from "./scheduler/TaskScheduler.js";
import { ServiceManager } from "./service/ServiceManager.js";
import { SqlStorage } from "./storage/SqlStorage.js";
import { Config, PluginData } from "./storage/PluginData.js";
import { PluginLogger } from "./logger/PluginLogger.js";
import { ActionManager } from "./command/ActionManager.js";
import { EventManager } from "./event/EventManager.js";
import { BackgroundMessenger } from "./discord/BackgroundMessenger.js";
import { VoicePlayer } from "./discord/VoicePlayer.js";
import { PluginResources } from "./storage/PluginResources.js";

export abstract class PluginBase {
  private readonly events = new EventManager();
  private readonly actions = new ActionManager();
  private readonly services = new ServiceManager();
  private invoke: (method: string, params: Params) => Promise<Json> = async () => {
    throw new Error("Plugin runtime unavailable");
  };
  private readonly config = new Config((method, params) => this.invoke(method, params));
  private readonly data = new PluginData((method, params) => this.invoke(method, params), "data");
  private readonly storage = new SqlStorage((method, params) => this.invoke(method, params));
  private readonly logger = new PluginLogger((method, params) => this.invoke(method, params));
  private readonly scheduler = new TaskScheduler((message) => this.logger.error(message));
  private readonly background = new BackgroundMessenger((method, params) =>
    this.invoke(method, params),
  );
  private readonly voice = new VoicePlayer((method, params) => this.invoke(method, params));
  private readonly resources = new PluginResources(
    (method, params) => this.invoke(method, params),
    this.data,
  );

  public getBackgroundMessenger(): BackgroundMessenger {
    return this.background;
  }

  public getVoicePlayer(): VoicePlayer {
    return this.voice;
  }

  public getResources(): PluginResources {
    return this.resources;
  }

  /** @internal */
  public bindRuntime(invoke: (method: string, params: Params) => Promise<Json>): void {
    this.invoke = invoke;
  }

  public getScheduler(): TaskScheduler {
    return this.scheduler;
  }

  public getServiceManager(): ServiceManager {
    return this.services;
  }

  public getConfig(): Config {
    return this.config;
  }

  public getData(): PluginData {
    return this.data;
  }

  public getStorage(): SqlStorage {
    return this.storage;
  }

  public getLogger(): PluginLogger {
    return this.logger;
  }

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
        this.scheduler.enable();
        this.events.beginRegistration();
        this.actions.beginRegistration();
        this.services.beginRegistration();
        try {
          await this.onEnable();
        } catch (error) {
          this.events.clear();
          this.actions.clear();
          this.services.clear();
          await this.scheduler.stop();
          throw error;
        } finally {
          this.events.endRegistration();
          this.actions.endRegistration();
          this.services.endRegistration();
        }
        break;

      case "disable":
        try {
          await this.scheduler.stop();
          await this.onDisable();
        } finally {
          this.events.clear();
          this.actions.clear();
          this.services.clear();
        }
        break;
    }
  }
}
