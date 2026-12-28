import { randomUUID } from "node:crypto";
import { performance } from "node:perf_hooks";

import {
  ErrorCode,
  RpcError,
  parseActionSnapshot,
  parseAutocompleteChoices,
  parseReply,
  parseModal,
  parseGatewayEvent,
  isSnowflake,
  parseResourceOperation,
  isMutationMethod,
  mutationCapabilities,
} from "@dison/protocol";
import type {
  ActionDefinition,
  ActionKind,
  ActionSnapshot,
  AutocompleteChoice,
  AutocompleteChoiceType,
  Json,
  Request,
  ReplyPayload,
  ModalPayload,
  GatewayEventSnapshot,
} from "@dison/protocol";

import type { ResourceContext, ResourceGateway } from "../discord/ResourceGateway.js";
import { SqlDataStore } from "../storage/SqlDataStore.js";
import { PluginDataStore } from "../storage/PluginDataStore.js";
import type { Logger } from "../logger/Logger.js";
import { CrashHistory } from "../recovery/CrashHistory.js";
import type { ResourceOwner } from "../resource/ResourceRegistry.js";
import { WorkerRuntime } from "../runtime/WorkerRuntime.js";
import { RuntimeServices } from "../runtime/RuntimeServices.js";
import { describeError } from "../runtime/errors.js";
import { CapabilityRegistry } from "../security/CapabilityRegistry.js";
import type { PluginManifest } from "./PluginManifest.js";
import { readPluginResource, savePluginResource } from "./PluginResource.js";

type PluginState =
  | "loading"
  | "loaded"
  | "enabled"
  | "failed"
  | "disabling"
  | "disabled"
  | "blocked"
  | "quarantined";

interface InteractionDelivery {
  defer(): Promise<void>;
  edit(content: ReplyPayload): Promise<void>;
  followUp(content: ReplyPayload): Promise<void>;
}

interface ReplyScope {
  readonly id: string;
  readonly send: (content: ReplyPayload) => Promise<void>;
  readonly method: "message.reply" | "interaction.reply" | "event" | "autocomplete";
  readonly showModal?: (modal: ModalPayload) => Promise<void>;
  readonly response?: InteractionDelivery;
  readonly choices?: {
    type: AutocompleteChoiceType;
    send: (choices: AutocompleteChoice[]) => Promise<void>;
  };
  modalSent: boolean;
  initialResponse?: boolean;
  count: number;
  resourceCount: number;
  readonly context: ResourceContext;
  tail: Promise<void>;
  accepting: boolean;
}

interface PluginRecord {
  manifest: PluginManifest;
  runtime?: WorkerRuntime;
  owner?: ResourceOwner;
  state: PluginState;
  reply?: ReplyScope;
  serviceBusy?: boolean;
  backgroundPending?: boolean;
  lastBackgroundSend?: number;
}

interface IncomingMessage {
  id: string;
  channelId: string;
  authorId: string;
  authorBot?: boolean;
  authorUsername?: string;
  guildId?: string | null;
  content: string;
}

export interface BackgroundChannel {
  readonly guildId: string;
  readonly channelId: string;
}

interface RecoveryOptions {
  readonly maxRestarts: number;
  readonly restartWindowMs: number;
}

/** DailyNews and DISCORD_TOKEN_DAILYNEWS share the key "dailynews"; hyphens become underscores. */
export function tokenKey(name: string): string {
  return name.toLowerCase().replaceAll("-", "_");
}

export class PluginManager {
  private readonly plugins = new Map<string, PluginRecord>();
  private readonly capabilities = new CapabilityRegistry();
  private readonly history: CrashHistory;
  private readonly timers = new Map<string, ReturnType<typeof setTimeout>>();
  private readonly pendingRecovery = new Set<string>();
  /** One dispatch at a time per bot; bots own disjoint plugins. */
  private readonly dispatches = new Map<string, Promise<void>>();
  private waiting = 0;
  /** Newest autocomplete per bot and user; older ones are skipped when their turn comes. */
  private readonly typing = new Map<string, ActionSnapshot>();
  private maintenance?: Promise<void>;
  private stopping = false;
  private shutdownTask?: Promise<void>;
  private ready = false;
  private readonly gateways = new Map<string, ResourceGateway>();
  private bots: ReadonlyMap<string, string> = new Map();
  private backgroundPending = 0;
  private voiceChannels: Readonly<Record<string, readonly BackgroundChannel[]>> = {};
  private backgroundChannels: Readonly<Record<string, readonly BackgroundChannel[]>> = {};
  private dataStore?: PluginDataStore;
  private dataRoot?: string;
  private sqlStore?: SqlDataStore;
  private readonly disabled = new Set<string>();

  public setBackgroundChannels(
    channels: Readonly<Record<string, readonly BackgroundChannel[]>>,
  ): void {
    if (this.plugins.size) {
      throw new Error("Background policy must be set before loading");
    }
    this.backgroundChannels = structuredClone(channels);
  }

  public setVoiceChannels(channels: Readonly<Record<string, readonly BackgroundChannel[]>>): void {
    if (this.plugins.size) {
      throw new Error("Voice policy must be set before loading");
    }
    this.voiceChannels = structuredClone(channels);
  }

  public setDisabled(names: ReadonlySet<string>): void {
    if (this.plugins.size) {
      throw new Error("Policy must be set before loading");
    }
    for (const name of names) {
      this.disabled.add(name);
    }
  }

  public getDetails(): object[] {
    return [...this.plugins.values()].map((record) => ({
      name: record.manifest.name,
      version: record.manifest.version,
      state: record.state,
      generation: record.state === "enabled" ? record.owner?.generation : undefined,
      disabledByOperator: this.disabled.has(record.manifest.name.toLowerCase()),
      depend: record.manifest.depend ?? [],
      softdepend: record.manifest.softdepend ?? [],
      permissions: record.manifest.permissions,
      grantedPermissions:
        record.state === "enabled" && record.owner
          ? this.capabilities.list(record.owner.generation)
          : [],
      events:
        record.state === "enabled" && record.owner
          ? this.services.events.eventsFor(record.owner)
          : [],
    }));
  }

  public setDataRoot(root: string, driver: "sqlite" | "postgresql" = "sqlite"): void {
    this.dataRoot = root;
    this.dataStore = new PluginDataStore(root);
    this.sqlStore = new SqlDataStore(root, driver, this.dataStore);
  }

  public getStorageHealth() {
    return this.sqlStore?.getHealth();
  }

  public setResourceGateway(gateway: ResourceGateway, bot = ""): void {
    this.gateways.set(bot, gateway);
  }

  /** Maps token names (see tokenKey) to bot keys; unmapped plugins use the default bot "". */
  public setBots(bots: ReadonlyMap<string, string>): void {
    this.bots = bots;
  }

  public getBot(plugin: string): string {
    return this.bots.get(tokenKey(plugin)) ?? "";
  }

  private findAction(kind: ActionKind, name: string, bot?: string) {
    const entry = this.services.commands.find(kind, name);
    return entry && (bot === undefined || this.getBot(entry.owner.name) === bot)
      ? entry
      : undefined;
  }

  public constructor(
    private readonly logger: Logger,
    private readonly timeout: number,
    private readonly grants: Readonly<Record<string, readonly string[]>> = {},
    public readonly services = new RuntimeServices(),
    private readonly recovery: RecoveryOptions = { maxRestarts: 0, restartWindowMs: 60000 },
  ) {
    this.history = new CrashHistory(recovery.maxRestarts, recovery.restartWindowMs);
  }

  public getStates(): ReadonlyMap<string, PluginState> {
    return new Map(
      Array.from(this.plugins.values(), (record) => [record.manifest.name, record.state]),
    );
  }

  private dependenciesReady(record: PluginRecord, loaded = false): boolean {
    return (record.manifest.depend ?? []).every((name) => {
      const state = this.plugins.get(name.toLowerCase())?.state;
      return state === "enabled" || (loaded && state === "loaded");
    });
  }

  public async load(manifests: readonly PluginManifest[]): Promise<void> {
    if (this.plugins.size || this.stopping) {
      throw new Error("Plugin manager already loaded or stopping");
    }
    for (const manifest of manifests) {
      this.plugins.set(manifest.name.toLowerCase(), { manifest, state: "disabled" });
    }
    for (const record of this.plugins.values()) {
      await this.loadRecord(record);
    }
  }

  private async loadRecord(record: PluginRecord): Promise<void> {
    if (this.disabled.has(record.manifest.name.toLowerCase())) {
      record.state = "disabled";
      return;
    }
    if (this.stopping || !this.dependenciesReady(record, true)) {
      record.state = "blocked";
      return;
    }
    record.state = "loading";
    try {
      const runtime = new WorkerRuntime(
        record.manifest,
        this.timeout,
        () => {
          if (
            record.runtime === runtime &&
            record.state !== "disabled" &&
            record.state !== "disabling" &&
            record.state !== "blocked" &&
            record.state !== "failed" &&
            record.state !== "quarantined"
          ) {
            const recover = record.state === "enabled";
            record.state = "failed";
            this.revoke(record);
            this.blockDependents(record.manifest.name);
            if (recover) {
              this.scheduleRecovery(record);
            }
          }
        },
        async (request) => {
          if (record.runtime !== runtime) {
            throw new RpcError(ErrorCode.Unavailable, "Stale worker");
          }
          return this.handleRequest(record, request);
        },
      );
      const owner = { name: record.manifest.name, generation: runtime.getGeneration() };
      record.runtime = runtime;
      record.owner = owner;
      this.capabilities.grant(
        owner.generation,
        record.manifest.permissions.filter((permission) =>
          this.grants[owner.name]?.includes(permission),
        ),
      );
      await runtime.load();
      if (record.state !== "loading") {
        throw new Error("Worker exited while loading");
      }
      record.state = "loaded";
    } catch (error) {
      await this.fail(record, "load", error);
    }
  }

  public async enable(): Promise<void> {
    for (const record of this.plugins.values()) {
      await this.enableRecord(record);
    }
    this.ready = true;
    this.startRecovery();
  }

  private async enableRecord(record: PluginRecord): Promise<void> {
    if (this.stopping || record.state !== "loaded" || !record.runtime || !record.owner) {
      return;
    }
    if (!this.dependenciesReady(record)) {
      record.state = "blocked";
      this.revoke(record);
      await record.runtime.stop(false).catch(() => {});
      return;
    }
    try {
      const registration = await record.runtime.enable();
      if (record.state !== "loaded") {
        throw new Error("Worker exited while enabling");
      }
      this.services.commands.registerAll(record.owner, registration.actions);
      for (const event of registration.events ??
        (registration.listeners ? ["messageCreate"] : [])) {
        this.services.events.register(record.owner, { event, handler: event, priority: 0 });
      }
      for (const service of registration.services ?? []) {
        this.services.services.register(
          record.owner,
          record.manifest.name.toLowerCase() + "/" + service,
          service,
        );
      }
      record.state = "enabled";
    } catch (error) {
      await this.fail(record, "enable", error);
    }
  }

  private blockDependents(name: string): void {
    const blocked = new Set([name.toLowerCase()]);
    for (const [key, record] of this.plugins) {
      if (
        (record.manifest.depend ?? []).some((dependency) => blocked.has(dependency.toLowerCase()))
      ) {
        blocked.add(key);
        if (record.state === "loaded" || record.state === "enabled" || record.state === "loading") {
          record.state = "blocked";
          this.revoke(record);
          void record.runtime?.stop(false).catch(() => {});
        }
      }
    }
  }

  private scheduleRecovery(record: PluginRecord): void {
    if (
      this.stopping ||
      this.disabled.has(record.manifest.name.toLowerCase()) ||
      this.recovery.maxRestarts === 0
    ) {
      return;
    }
    const key = record.manifest.name.toLowerCase();
    if (this.timers.has(key) || this.pendingRecovery.has(key)) {
      return;
    }
    if (this.history.record(key)) {
      record.state = "quarantined";
      return;
    }
    const timer = setTimeout(() => {
      this.timers.delete(key);
      this.pendingRecovery.add(key);
      this.startRecovery();
    }, 1000);
    timer.unref();
    this.timers.set(key, timer);
  }

  private startRecovery(): void {
    if (!this.ready || this.stopping || this.maintenance || this.pendingRecovery.size === 0) {
      return;
    }
    this.maintenance = this.recover()
      .catch((error: unknown) => {
        void this.logger
          .write("error", "Plugin recovery failed: " + describeError(error))
          .catch(() => {});
      })
      .finally(() => {
        this.maintenance = undefined;
        this.startRecovery();
      });
  }

  private async recover(): Promise<void> {
    await Promise.allSettled(this.dispatches.values());
    if (this.stopping) {
      return;
    }
    const keys = [...this.pendingRecovery];
    this.pendingRecovery.clear();
    for (const key of keys) {
      if (this.stopping) {
        return;
      }
      const record = this.plugins.get(key);
      if (!record || record.state !== "failed" || this.disabled.has(key)) {
        continue;
      }
      if (!this.dependenciesReady(record)) {
        record.state = "blocked";
        continue;
      }
      await record.runtime?.stop(false).catch(() => {});
      await this.loadRecord(record);
      await this.enableRecord(record);
      if (record.state !== ("enabled" as PluginState)) {
        this.scheduleRecovery(record);
      }
    }
    for (const record of this.plugins.values()) {
      if (this.stopping) {
        return;
      }
      if (record.state === "blocked" && this.dependenciesReady(record)) {
        await record.runtime?.stop(false).catch(() => {});
        await this.loadRecord(record);
        await this.enableRecord(record);
      }
    }
  }

  public async manage(
    operation: "enable" | "disable" | "reload",
    name: string,
    replacement: PluginManifest | undefined,
    persist: (names: ReadonlySet<string>) => Promise<void>,
    timeout: number,
  ): Promise<void> {
    if (!this.ready || this.stopping || this.maintenance) {
      throw new Error("Plugin manager busy");
    }
    const key = name.toLowerCase();
    const record = this.plugins.get(key);
    if (!record) {
      throw new Error("Unknown plugin");
    }
    if (
      operation !== "enable" &&
      [...this.plugins.values()].some(
        (other) =>
          ["enabled", "loaded", "loading"].includes(other.state) &&
          (other.manifest.depend ?? []).some((dependency) => dependency.toLowerCase() === key),
      )
    ) {
      throw new Error("Active required dependents; disable them first");
    }
    if (operation !== "disable" && !this.dependenciesReady(record)) {
      throw new Error("Required dependencies are not enabled");
    }
    if (operation === "reload") {
      if (
        !replacement ||
        replacement.name !== record.manifest.name ||
        JSON.stringify(replacement.depend ?? []) !== JSON.stringify(record.manifest.depend ?? []) ||
        JSON.stringify(replacement.softdepend ?? []) !==
          JSON.stringify(record.manifest.softdepend ?? [])
      ) {
        throw new Error("Plugin identity or dependencies changed; use full reload");
      }
      if (this.disabled.has(key)) {
        throw new Error("Enable the plugin before reloading");
      }
    }

    const task = this.performManagement(operation, key, record, replacement, persist, timeout);
    this.maintenance = task;
    try {
      await task;
    } finally {
      this.maintenance = undefined;
      this.startRecovery();
    }
  }

  private async performManagement(
    operation: "enable" | "disable" | "reload",
    key: string,
    record: PluginRecord,
    replacement: PluginManifest | undefined,
    persist: (names: ReadonlySet<string>) => Promise<void>,
    timeout: number,
  ): Promise<void> {
    await Promise.allSettled(this.dispatches.values());
    if (this.stopping) {
      throw new Error("Core stopping");
    }
    if (operation === "enable" && record.state === "enabled") {
      return;
    }
    const next = new Set(this.disabled);
    if (operation === "disable") {
      next.add(key);
    } else {
      next.delete(key);
    }
    if (operation !== "reload") {
      await persist(next);
      this.disabled.clear();
      for (const name of next) {
        this.disabled.add(name);
      }
    }
    clearTimeout(this.timers.get(key));
    this.timers.delete(key);
    this.pendingRecovery.delete(key);
    this.history.reset(key);
    const graceful = record.state === "enabled";
    record.state = graceful ? "disabling" : "disabled";
    this.revoke(record);
    const runtime = record.runtime;
    const deadline = setTimeout(() => {
      void runtime?.stop(false).catch(() => {});
    }, timeout);
    try {
      await runtime?.stop(graceful).catch(() => {});
    } finally {
      clearTimeout(deadline);
      record.state = "disabled";
      record.runtime = undefined;
      record.owner = undefined;
    }
    if (operation === "disable" || this.stopping) {
      return;
    }
    if (replacement) {
      record.manifest = replacement;
    }
    await this.loadRecord(record);
    await this.enableRecord(record);
    if (record.state !== ("enabled" as PluginState)) {
      throw new Error("Plugin activation failed; inspect status and logs");
    }
  }

  public getActionDefinitions(bot?: string): ActionDefinition[] {
    return this.services.commands
      .definitions()
      .filter((action) => this.findAction(action.kind, action.name, bot));
  }

  public hasAction(kind: ActionKind, name: string, bot?: string): boolean {
    return this.findAction(kind, name, bot) !== undefined;
  }

  public opensModal(kind: ActionKind, name: string): boolean {
    return this.services.commands.find(kind, name)?.value.opensModal === true;
  }

  private async invokeScoped(
    owner: ResourceOwner,
    method: "plugin.message" | "plugin.action" | "plugin.event",
    payload: Json,
    replyMethod: ReplyScope["method"],
    context: ResourceContext,
    deliver: (content: ReplyPayload) => Promise<void>,
    showModal?: (modal: ModalPayload) => Promise<void>,
    response?: InteractionDelivery,
    choices?: ReplyScope["choices"],
  ): Promise<void> {
    const record = this.plugins.get(owner.name.toLowerCase());
    if (
      !record ||
      record.state !== "enabled" ||
      record.owner?.generation !== owner.generation ||
      !record.runtime ||
      record.serviceBusy ||
      !this.dependenciesReady(record)
    ) {
      return;
    }
    const scope: ReplyScope = {
      id: randomUUID(),
      count: 0,
      modalSent: false,
      showModal,
      response,
      choices,
      resourceCount: 0,
      context,
      method: replyMethod,
      send: deliver,
      tail: Promise.resolve(),
      accepting: true,
    };
    record.reply = scope;
    try {
      await record.runtime.invoke(method, {
        [method === "plugin.message" ? "message" : method === "plugin.event" ? "event" : "action"]:
          payload,
        scope: scope.id,
      });
    } catch (error) {
      if (record.state === "enabled") {
        // A worker that answered is healthy: only its handler failed.
        const lost =
          error instanceof RpcError &&
          (error.code === ErrorCode.Timeout || error.code === ErrorCode.Unavailable);
        if (lost) {
          await this.fail(record, method, error);
          this.scheduleRecovery(record);
        } else {
          await this.logger.write(
            "error",
            `Plugin handler failed: ${record.manifest.name}: ${describeError(error)}`,
          );
        }
      }
    } finally {
      scope.accepting = false;
      await scope.tail;
      if (record.reply === scope) {
        record.reply = undefined;
      }
    }
  }

  /** Autocomplete fires per keystroke, so overlapping work queues briefly instead of failing. */
  private async waitForDispatch(current: Promise<void>, timeoutMs: number): Promise<void> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    this.waiting += 1;
    try {
      await Promise.race([
        current.catch(() => {}),
        new Promise<void>((resolve) => {
          timer = setTimeout(resolve, timeoutMs);
        }),
      ]);
    } finally {
      clearTimeout(timer);
      this.waiting -= 1;
    }
  }

  private async dispatch(
    execute: (deliver: (content: ReplyPayload) => Promise<void>) => Promise<void>,
    deliver?: (content: ReplyPayload) => Promise<void>,
    bot = "",
  ): Promise<ReplyPayload[]> {
    const deadline = Date.now() + 10000;
    // Several waiters can wake together, so each rechecks before taking the turn.
    for (
      let current = this.dispatches.get(bot);
      current && !this.stopping && !this.maintenance && this.waiting < 64 && Date.now() < deadline;
      current = this.dispatches.get(bot)
    ) {
      await this.waitForDispatch(current, deadline - Date.now());
    }
    if (this.stopping || this.dispatches.has(bot) || this.maintenance) {
      throw new RpcError(ErrorCode.Overloaded, "Dispatcher busy");
    }
    const replies: ReplyPayload[] = [];
    const dispatch = execute(async (content) => {
      await deliver?.(content);
      replies.push(content);
    });
    this.dispatches.set(bot, dispatch);
    try {
      await dispatch;
      return replies;
    } finally {
      this.dispatches.delete(bot);
    }
  }

  public async dispatchMessage(
    message: IncomingMessage,
    deliver?: (content: ReplyPayload) => Promise<void>,
    bot?: string,
  ): Promise<ReplyPayload[]> {
    const payload = { ...message, authorBot: message.authorBot ?? false };
    return this.dispatch(
      async (send) => {
        await this.services.events.dispatch("messageCreate", payload, async (owner) => {
          if (bot !== undefined && this.getBot(owner.name) !== bot) {
            return;
          }
          await this.invokeScoped(
            owner,
            "plugin.message",
            payload,
            "message.reply",
            { guildId: payload.guildId ?? null, userId: payload.authorId },
            send,
          );
        });
        if (!payload.authorBot && payload.content.startsWith("!")) {
          const [name, ...args] = payload.content.slice(1).trim().split(/\s+/);
          const command = name ? this.findAction("command", name, bot) : undefined;
          if (command) {
            const action = parseActionSnapshot({
              kind: "message",
              name,
              userId: payload.authorId,
              channelId: payload.channelId,
              guildId: payload.guildId ?? null,
              args: command.value.subcommands?.some((entry) => entry.name === args[0])
                ? args.slice(1)
                : args,
              ...(command.value.subcommands?.some((entry) => entry.name === args[0])
                ? { subcommand: args[0] }
                : {}),
              values: [],
              fields: {},
            });
            await this.invokeScoped(
              command.owner,
              "plugin.action",
              action,
              "message.reply",
              { guildId: action.guildId, userId: action.userId },
              send,
            );
          }
        }
      },
      deliver,
      bot,
    );
  }

  public async dispatchEvent(input: GatewayEventSnapshot, bot?: string): Promise<void> {
    const event = parseGatewayEvent(input);
    await this.dispatch(
      async () => {
        await this.services.events.dispatch(event.type, event, async (owner) => {
          if (bot !== undefined && this.getBot(owner.name) !== bot) {
            return;
          }
          await this.invokeScoped(
            owner,
            "plugin.event",
            event,
            "event",
            { guildId: event.guildId, userId: "userId" in event ? event.userId : "" },
            async () => {
              throw new Error("This event cannot be replied to");
            },
          );
        });
      },
      undefined,
      bot,
    );
  }

  public async dispatchInteraction(
    input: ActionSnapshot,
    deliver?: (content: ReplyPayload) => Promise<void>,
    showModal?: (modal: ModalPayload) => Promise<void>,
    response?: InteractionDelivery,
    bot?: string,
  ): Promise<ReplyPayload[]> {
    const action = parseActionSnapshot(input);
    if (action.kind === "message" || action.kind === "autocomplete") {
      throw new Error("Expected interaction");
    }
    const entry = this.findAction(
      action.kind === "slash" ? "command" : action.kind,
      action.name,
      bot,
    );
    if (
      !entry ||
      (entry.value.subcommands
        ? !entry.value.subcommands.some((sub) => sub.name === action.subcommand)
        : action.subcommand !== undefined)
    ) {
      throw new Error("Unknown interaction");
    }
    return this.dispatch(
      (send) =>
        this.invokeScoped(
          entry.owner,
          "plugin.action",
          action,
          "interaction.reply",
          { guildId: action.guildId, userId: action.userId },
          send,
          entry.value.opensModal && action.kind !== "modal" ? showModal : undefined,
          entry.value.opensModal ? undefined : response,
        ),
      deliver,
      bot,
    );
  }

  public async dispatchAutocomplete(
    input: ActionSnapshot,
    deliver: (choices: AutocompleteChoice[]) => Promise<void>,
    bot?: string,
  ): Promise<void> {
    const action = parseActionSnapshot(input);
    if (action.kind !== "autocomplete" || !action.focused) {
      throw new Error("Expected autocomplete");
    }
    const entry = this.findAction("command", action.name, bot);
    const options = entry?.value.subcommands
      ? entry.value.subcommands.find((sub) => sub.name === action.subcommand)?.options
      : action.subcommand === undefined
        ? entry?.value.options
        : undefined;
    const option = options?.find((item) => item.name === action.focused?.name && item.autocomplete);
    if (
      !entry ||
      !option ||
      (option.type !== "string" && option.type !== "integer" && option.type !== "number")
    ) {
      throw new Error("Unknown autocomplete option");
    }
    const type = option.type;
    const typingKey = (bot ?? "") + ":" + action.userId;
    const received = Date.now();
    this.typing.set(typingKey, action);
    try {
      await this.dispatch(
        async (send) => {
          // Discord drops autocomplete answers after three seconds.
          if (this.typing.get(typingKey) !== action || Date.now() - received > 2000) {
            return;
          }
          await this.invokeScoped(
            entry.owner,
            "plugin.action",
            action,
            "autocomplete",
            { guildId: action.guildId, userId: action.userId },
            send,
            undefined,
            undefined,
            { type, send: deliver },
          );
        },
        undefined,
        bot,
      );
    } finally {
      if (this.typing.get(typingKey) === action) {
        this.typing.delete(typingKey);
      }
    }
  }

  public stop(timeout = 10000): Promise<void> {
    if (!this.shutdownTask) {
      this.stopping = true;
      this.ready = false;
      this.shutdownTask = this.shutdown(timeout);
    }
    return this.shutdownTask;
  }

  private async shutdown(timeout: number): Promise<void> {
    for (const timer of this.timers.values()) {
      clearTimeout(timer);
    }
    this.timers.clear();
    this.pendingRecovery.clear();
    let forced = false;
    const deadline = setTimeout(() => {
      forced = true;
      for (const record of this.plugins.values()) {
        record.state = "disabled";
        this.revoke(record);
        void record.runtime?.stop(false).catch(() => {});
      }
    }, timeout);

    try {
      await this.maintenance;
      await Promise.allSettled(this.dispatches.values());
      for (const record of [...this.plugins.values()].reverse()) {
        const graceful = !forced && record.state === "enabled";
        record.state = graceful ? "disabling" : "disabled";
        this.revoke(record);
        await record.runtime?.stop(graceful).catch(() => {});
        record.state = "disabled";
      }
    } finally {
      clearTimeout(deadline);
      this.plugins.clear();
      await this.sqlStore?.close();
    }
  }

  private async sendBackground(record: PluginRecord, request: Request): Promise<Json> {
    const { guildId, channelId, content } = request.params;
    if (
      Object.keys(request.params).length !== 3 ||
      !isSnowflake(guildId) ||
      !isSnowflake(channelId)
    ) {
      throw new RpcError(ErrorCode.InvalidParams, "Invalid background destination");
    }
    if (
      !this.ready ||
      this.stopping ||
      this.maintenance ||
      record.state !== "enabled" ||
      !record.owner ||
      !this.dependenciesReady(record)
    ) {
      throw new RpcError(ErrorCode.Unavailable, "Background send unavailable");
    }
    const gateway = this.gateways.get(this.getBot(record.manifest.name));
    const send = gateway?.sendBackground?.bind(gateway);
    if (!send) {
      throw new RpcError(ErrorCode.Unavailable, "Background gateway unavailable");
    }
    try {
      this.capabilities.require(record.owner.generation, "discord.background.send");
    } catch {
      throw this.notGranted(record, "discord.background.send");
    }
    const name = record.manifest.name;
    const destinations = Object.hasOwn(this.backgroundChannels, name)
      ? this.backgroundChannels[name]
      : [];
    if (
      !destinations?.some((entry) => entry.guildId === guildId && entry.channelId === channelId)
    ) {
      throw new RpcError(
        ErrorCode.PermissionDenied,
        `Channel ${channelId} is not approved; add it to backgroundChannels.${name} in dison.yml and restart`,
      );
    }
    let payload: ReplyPayload;
    try {
      payload = parseReply(content);
      this.validateComponentOwners(record, payload);
    } catch {
      throw new RpcError(ErrorCode.InvalidParams, "Invalid background message");
    }
    const now = performance.now();
    if (
      record.backgroundPending ||
      this.backgroundPending >= 16 ||
      (record.lastBackgroundSend !== undefined && now - record.lastBackgroundSend < 5000)
    ) {
      throw new RpcError(
        ErrorCode.Overloaded,
        "Background send rate limit; wait 5 seconds between sends",
      );
    }
    record.backgroundPending = true;
    record.lastBackgroundSend = now;
    this.backgroundPending += 1;
    try {
      return await send(guildId, channelId, payload);
    } finally {
      record.backgroundPending = false;
      this.backgroundPending -= 1;
    }
  }

  private async handleVoice(record: PluginRecord, request: Request): Promise<Json> {
    const name = record.manifest.name;
    if (!this.ready || this.stopping || record.state !== "enabled" || !record.owner) {
      throw new RpcError(ErrorCode.Unavailable, "Voice unavailable");
    }
    try {
      this.capabilities.require(record.owner.generation, "discord.voice.play");
    } catch {
      throw this.notGranted(record, "discord.voice.play");
    }
    const voice = this.gateways.get(this.getBot(name))?.voice;
    if (!voice) {
      throw new RpcError(ErrorCode.Unavailable, "Voice gateway unavailable");
    }
    if (request.method === "plugin.voice.stop") {
      return voice.stop(name);
    }
    if (request.method === "plugin.voice.status") {
      return voice.isPlaying(name);
    }
    const { guildId, channelId, url } = request.params;
    if (
      request.method !== "plugin.voice.play" ||
      Object.keys(request.params).length !== 3 ||
      !isSnowflake(guildId) ||
      !isSnowflake(channelId) ||
      typeof url !== "string" ||
      url.length > 4096 ||
      !URL.canParse(url) ||
      new URL(url).protocol !== "https:"
    ) {
      throw new RpcError(
        ErrorCode.InvalidParams,
        "Invalid voice request; the URL must start with https://",
      );
    }
    const channels = Object.hasOwn(this.voiceChannels, name) ? this.voiceChannels[name] : [];
    if (!channels?.some((entry) => entry.guildId === guildId && entry.channelId === channelId)) {
      throw new RpcError(
        ErrorCode.PermissionDenied,
        `Voice channel ${channelId} is not approved; add it to voiceChannels.${name} in dison.yml and restart`,
      );
    }
    const generation = record.owner.generation;
    await voice.play(name, guildId, channelId, new URL(url).href);
    if (record.owner?.generation !== generation) {
      voice.stop(name);
      throw new RpcError(ErrorCode.Unavailable, "Voice unavailable");
    }
    return null;
  }

  private async handleRequest(record: PluginRecord, request: Request): Promise<Json> {
    if (request.method.startsWith("plugin.voice.")) {
      return this.handleVoice(record, request);
    }
    if (request.method === "plugin.background.send") {
      return this.sendBackground(record, request);
    }
    if (request.method === "plugin.resource.save") {
      if (
        !record.owner ||
        !["loading", "loaded", "enabled"].includes(record.state) ||
        !this.dataRoot ||
        Object.keys(request.params).length !== 2 ||
        typeof request.params.path !== "string" ||
        typeof request.params.destination !== "string"
      ) {
        throw new RpcError(ErrorCode.InvalidParams, "Invalid resource save request");
      }
      return savePluginResource(
        record.manifest.resourceRoot,
        this.dataRoot,
        record.manifest.name,
        request.params.path,
        request.params.destination,
      );
    }
    if (request.method === "plugin.resource.read") {
      if (
        !record.owner ||
        !["loading", "loaded", "enabled", "disabling"].includes(record.state) ||
        Object.keys(request.params).length !== 1 ||
        typeof request.params.path !== "string"
      ) {
        throw new RpcError(ErrorCode.InvalidParams, "Invalid resource request");
      }
      return readPluginResource(record.manifest.resourceRoot, request.params.path);
    }
    if (
      request.method === "plugin.log" ||
      request.method.startsWith("plugin.data.") ||
      request.method.startsWith("plugin.storage.")
    ) {
      return this.handleLocalRequest(record, request);
    }
    const resource =
      request.method === "resource.get" ||
      request.method === "channel.send" ||
      request.method === "message.fetch" ||
      isMutationMethod(request.method);
    const choiceRequest = request.method === "interaction.choices";
    const modalRequest = request.method === "interaction.modal";
    const responseRequest = [
      "interaction.defer",
      "interaction.edit",
      "interaction.followUp",
    ].includes(request.method);
    const serviceRequest = request.method === "service.call";
    if (
      !resource &&
      !choiceRequest &&
      !modalRequest &&
      !responseRequest &&
      !serviceRequest &&
      request.method !== "message.reply" &&
      request.method !== "interaction.reply"
    ) {
      throw new RpcError(ErrorCode.MethodNotFound, "Unsupported method");
    }
    const scope = record.reply;
    if (
      record.state !== "enabled" ||
      !record.owner ||
      !scope ||
      !scope.accepting ||
      request.params.scope !== scope.id ||
      (!resource &&
        !choiceRequest &&
        !modalRequest &&
        !responseRequest &&
        !serviceRequest &&
        request.method !== scope.method) ||
      ((modalRequest || responseRequest) && scope.method !== "interaction.reply") ||
      (scope.method === "autocomplete" && !choiceRequest) ||
      (choiceRequest && scope.method !== "autocomplete") ||
      !this.dependenciesReady(record)
    ) {
      throw new RpcError(ErrorCode.Unavailable, "Invocation scope expired");
    }
    if (serviceRequest) {
      if (scope.resourceCount >= 16) {
        throw new RpcError(ErrorCode.Overloaded, "Service operation limit");
      }
      scope.resourceCount += 1;
      return this.queueScoped(record, scope, () => this.callService(record, request));
    }
    const permission = choiceRequest
      ? "discord.interaction.reply"
      : isMutationMethod(request.method)
        ? mutationCapabilities[request.method]
        : request.method === "resource.get"
          ? "discord.resource.read"
          : request.method === "channel.send"
            ? "discord.channel.send"
            : request.method === "message.fetch"
              ? "discord.message.read"
              : "discord." + scope.method;
    try {
      this.capabilities.require(record.owner.generation, permission);
    } catch {
      throw this.notGranted(record, permission);
    }
    if (choiceRequest) {
      const choices = scope.choices;
      if (!choices || scope.count !== 0 || Object.keys(request.params).length !== 2) {
        throw new RpcError(ErrorCode.InvalidParams, "Invalid autocomplete response");
      }
      let payload: AutocompleteChoice[];
      try {
        payload = parseAutocompleteChoices(request.params.choices, choices.type);
      } catch {
        throw new RpcError(ErrorCode.InvalidParams, "Invalid autocomplete choices");
      }
      scope.count += 1;
      await this.queueScoped(record, scope, () => choices.send(payload));
      return null;
    }
    if (responseRequest) {
      const response = scope.response;
      if (!response || scope.modalSent || scope.showModal || scope.count >= 8) {
        throw new RpcError(ErrorCode.Unavailable, "Interaction response unavailable");
      }
      if (request.method === "interaction.defer") {
        if (Object.keys(request.params).length !== 1 || scope.count !== 0) {
          throw new RpcError(ErrorCode.InvalidParams, "Invalid interaction defer");
        }
        scope.count += 1;
        await this.queueScoped(record, scope, () => response.defer());
        return null;
      }
      if (
        Object.keys(request.params).length !== 2 ||
        (request.method === "interaction.followUp" && !scope.initialResponse)
      ) {
        throw new RpcError(ErrorCode.InvalidParams, "Invalid interaction response");
      }
      let content: ReplyPayload;
      try {
        content = parseReply(request.params.content);
        this.validateComponentOwners(record, content);
      } catch {
        throw new RpcError(ErrorCode.InvalidParams, "Invalid response payload");
      }
      scope.count += 1;
      await this.queueScoped(record, scope, async () => {
        if (request.method === "interaction.edit") {
          await response.edit(content);
          scope.initialResponse = true;
        } else {
          await response.followUp(content);
        }
      });
      return null;
    }
    if (modalRequest) {
      if (
        !scope.showModal ||
        scope.count !== 0 ||
        scope.modalSent ||
        Object.keys(request.params).length !== 2
      ) {
        throw new RpcError(ErrorCode.InvalidParams, "Modal response unavailable");
      }
      let modal: ModalPayload;
      try {
        modal = parseModal(request.params.modal);
        this.requireComponentOwner(record, "modal", modal.custom_id);
      } catch {
        throw new RpcError(ErrorCode.InvalidParams, "Invalid modal");
      }
      scope.modalSent = true;
      const show = scope.showModal;
      await this.queueScoped(record, scope, () => show(modal));
      return null;
    }
    if (resource) {
      const gateway = this.gateways.get(this.getBot(record.manifest.name));
      if (!gateway) {
        throw new RpcError(ErrorCode.Unavailable, "No Discord resource gateway");
      }
      if (scope.resourceCount >= 16) {
        throw new RpcError(ErrorCode.Overloaded, "Resource operation limit");
      }
      let operation;
      try {
        operation = parseResourceOperation(request.method, request.params);
      } catch {
        throw new RpcError(ErrorCode.InvalidParams, "Invalid resource operation");
      }
      if (operation.method === "channel.send" || operation.method === "message.edit") {
        this.validateComponentOwners(record, operation.content);
      }
      scope.resourceCount += 1;
      return this.queueScoped(record, scope, () => gateway.execute(operation, scope.context));
    }
    if (Object.keys(request.params).length !== 2 || scope.count >= 8 || scope.modalSent) {
      throw new RpcError(ErrorCode.InvalidParams, "Invalid reply or reply limit");
    }
    let content: ReplyPayload;
    try {
      content = parseReply(request.params.content);
      this.validateComponentOwners(record, content);
    } catch {
      throw new RpcError(ErrorCode.InvalidParams, "Invalid reply payload");
    }
    scope.count += 1;
    await this.queueScoped(record, scope, async () => {
      await scope.send(content);
      scope.initialResponse = true;
    });
    return null;
  }

  private async callService(caller: PluginRecord, request: Request): Promise<Json> {
    const { plugin, name, method, input } = request.params;
    if (
      Object.keys(request.params).length !== 5 ||
      typeof plugin !== "string" ||
      !/^[A-Za-z][A-Za-z0-9_-]{0,63}$/.test(plugin) ||
      typeof name !== "string" ||
      !/^[A-Za-z][A-Za-z0-9_.-]{0,63}$/.test(name) ||
      typeof method !== "string" ||
      !/^[A-Za-z][A-Za-z0-9_.-]{0,63}$/.test(method) ||
      input === undefined
    ) {
      throw new RpcError(ErrorCode.InvalidParams, "Invalid service call");
    }
    const key = plugin.toLowerCase();
    const allowed = [...(caller.manifest.depend ?? []), ...(caller.manifest.softdepend ?? [])];
    if (!allowed.some((dependency) => dependency.toLowerCase() === key)) {
      throw new RpcError(ErrorCode.PermissionDenied, "Undeclared service dependency");
    }
    const registration = this.services.services.resolve(key + "/" + name);
    const target = this.plugins.get(key);
    if (
      !registration ||
      !target ||
      target.state !== "enabled" ||
      !target.runtime ||
      target.owner?.generation !== registration.owner.generation ||
      !this.dependenciesReady(target)
    ) {
      throw new RpcError(ErrorCode.Unavailable, "Service unavailable");
    }
    if (target.reply || target.serviceBusy) {
      throw new RpcError(ErrorCode.Overloaded, "Service worker busy");
    }
    target.serviceBusy = true;
    try {
      return await target.runtime.invoke("plugin.service", { name, method, input });
    } catch (error) {
      if (
        target.state === "enabled" &&
        error instanceof RpcError &&
        (error.code === ErrorCode.Timeout || error.code === ErrorCode.Unavailable)
      ) {
        await this.fail(target, "service transport", error);
      } else {
        await this.logger.write(
          "warn",
          `Plugin service failed: ${target.manifest.name}: ${describeError(error)}`,
        );
      }
      throw error;
    } finally {
      target.serviceBusy = false;
    }
  }

  private requireComponentOwner(record: PluginRecord, kind: ActionKind, id: string): void {
    const action = this.services.commands.find(kind, id);
    if (!record.owner || action?.owner.generation !== record.owner.generation) {
      throw new RpcError(ErrorCode.PermissionDenied, "Component handler not owned by plugin");
    }
  }

  private validateComponentOwners(record: PluginRecord, content: ReplyPayload): void {
    if (typeof content !== "string") {
      for (const row of content.components ?? []) {
        for (const component of row.components) {
          this.requireComponentOwner(
            record,
            component.type === 2 ? "button" : "select",
            component.custom_id,
          );
        }
      }
    }
  }

  private async handleLocalRequest(record: PluginRecord, request: Request): Promise<Json> {
    if (!record.owner || !["loading", "loaded", "enabled", "disabling"].includes(record.state)) {
      throw new RpcError(ErrorCode.Unavailable, "Plugin runtime unavailable");
    }
    if (request.method === "plugin.log") {
      const { level, message } = request.params;
      if (
        Object.keys(request.params).length !== 2 ||
        (level !== "info" && level !== "warn" && level !== "error") ||
        typeof message !== "string" ||
        message.length > 2000
      ) {
        throw new RpcError(ErrorCode.InvalidParams, "Invalid plugin log");
      }
      await this.logger.write(level, "[" + record.manifest.name + "] " + message);
      return null;
    }
    if (request.method.startsWith("plugin.storage.")) {
      if (!this.sqlStore) {
        throw new RpcError(ErrorCode.Unavailable, "SQL storage unavailable");
      }
      return this.sqlStore.execute(record.manifest.name, request.method, request.params);
    }
    if (!this.dataStore) {
      throw new RpcError(ErrorCode.Unavailable, "Plugin data unavailable");
    }
    return this.dataStore.execute(record.manifest.name, request.method, request.params);
  }

  private async queueScoped<T>(
    record: PluginRecord,
    scope: ReplyScope,
    execute: () => Promise<T>,
  ): Promise<T> {
    const delivery = scope.tail.then(async () => {
      if (record.reply !== scope || record.state !== "enabled") {
        throw new RpcError(ErrorCode.Unavailable, "Invocation scope revoked");
      }
      let timer: ReturnType<typeof setTimeout> | undefined;
      try {
        return await Promise.race([
          execute(),
          new Promise<never>((_, reject) => {
            timer = setTimeout(() => {
              scope.accepting = false;
              if (record.reply === scope) {
                record.reply = undefined;
              }
              reject(new RpcError(ErrorCode.Timeout, "Operation timed out"));
            }, this.timeout);
          }),
        ]);
      } finally {
        clearTimeout(timer);
      }
    });
    scope.tail = delivery.then(
      () => {},
      () => {},
    );
    return delivery;
  }

  private revoke(record: PluginRecord): void {
    if (record.reply) {
      record.reply.accepting = false;
    }
    record.reply = undefined;
    this.gateways.get(this.getBot(record.manifest.name))?.voice?.stop(record.manifest.name);
    if (record.owner) {
      this.capabilities.revoke(record.owner.generation);
      this.services.revoke(record.owner);
    }
  }

  private notGranted(record: PluginRecord, permission: string): RpcError {
    const { name, permissions } = record.manifest;
    return new RpcError(
      ErrorCode.PermissionDenied,
      permissions.includes(permission)
        ? `${permission} is not granted; add it to pluginGrants.${name} in dison.yml and restart`
        : `${permission} is not requested; add it to the permissions in the ${name} manifest`,
    );
  }

  private async fail(record: PluginRecord, phase: string, error: unknown): Promise<void> {
    record.state = "failed";
    this.revoke(record);
    this.blockDependents(record.manifest.name);
    await record.runtime?.stop(false).catch(() => {});
    const reason =
      error instanceof RpcError && error.code === ErrorCode.Unavailable
        ? "its worker process stopped unexpectedly"
        : describeError(error);
    await this.logger.write("error", `Plugin ${phase} failed: ${record.manifest.name}: ${reason}`);
  }
}
