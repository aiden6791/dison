import { randomUUID } from "node:crypto";

import { ErrorCode, RpcError } from "@dison/protocol";
import type { Json, Request } from "@dison/protocol";

import type { Logger } from "../logger/Logger.js";
import type { ResourceOwner } from "../resource/ResourceRegistry.js";
import { WorkerRuntime } from "../runtime/WorkerRuntime.js";
import { RuntimeServices } from "../runtime/RuntimeServices.js";
import { CapabilityRegistry } from "../security/CapabilityRegistry.js";
import type { PluginManifest } from "./PluginManifest.js";

type PluginState = "loading" | "loaded" | "enabled" | "failed" | "disabled";

interface ReplyScope {
  readonly id: string;
  readonly send: (content: string) => Promise<void>;
  count: number;
}

interface PluginRecord {
  readonly runtime: WorkerRuntime;
  readonly owner: ResourceOwner;
  state: PluginState;
  reply?: ReplyScope;
}

interface IncomingMessage {
  id: string;
  channelId: string;
  authorId: string;
  authorBot?: boolean;
  content: string;
}

export class PluginManager {
  private readonly plugins = new Map<string, PluginRecord>();
  private readonly capabilities = new CapabilityRegistry();
  private activeDispatch?: Promise<void>;
  private stopping = false;

  public constructor(
    private readonly logger: Logger,
    private readonly timeout: number,
    private readonly grants: Readonly<Record<string, readonly string[]>> = {},
    public readonly services = new RuntimeServices(),
  ) {}

  public getStates(): ReadonlyMap<string, PluginState> {
    return new Map(Array.from(this.plugins, ([name, record]) => [name, record.state]));
  }

  public async load(manifests: readonly PluginManifest[]): Promise<void> {
    for (const manifest of manifests) {
      let record: PluginRecord | undefined;

      try {
        const runtime = new WorkerRuntime(
          manifest,
          this.timeout,
          () => {
            if (record) {
              this.revoke(record);
              if (record.state !== "disabled") {
                record.state = "failed";
              }
            }
          },
          async (request) => {
            if (!record) {
              throw new RpcError(ErrorCode.Unavailable, "Plugin unavailable");
            }
            return this.handleRequest(record, request);
          },
        );

        const owner = { name: manifest.name, generation: runtime.getGeneration() };
        record = { runtime, owner, state: "loading" };
        this.plugins.set(manifest.name, record);
        this.capabilities.grant(
          owner.generation,
          manifest.permissions.filter((permission) =>
            this.grants[manifest.name]?.includes(permission),
          ),
        );

        await runtime.load();
        record.state = "loaded";
      } catch {
        if (record) {
          await this.fail(record, "load");
        } else {
          await this.logger.write("error", `Plugin load failed: ${manifest.name}`);
        }
      }
    }
  }

  public async enable(): Promise<void> {
    for (const record of this.plugins.values()) {
      if (record.state !== "loaded") {
        continue;
      }

      try {
        if (await record.runtime.enable()) {
          this.services.events.register(record.owner, {
            event: "messageCreate",
            handler: "messageCreate",
            priority: 0,
          });
        }

        record.state = "enabled";
      } catch {
        await this.fail(record, "enable");
      }
    }
  }

  public async dispatchMessage(
    message: IncomingMessage,
    deliver?: (content: string) => Promise<void>,
  ): Promise<string[]> {
    if (this.stopping || this.activeDispatch) {
      throw new RpcError(ErrorCode.Overloaded, "Message dispatcher busy");
    }

    const replies: string[] = [];
    const payload = { ...message, authorBot: message.authorBot ?? false };

    const dispatch = this.services.events
      .dispatch("messageCreate", payload, async (owner) => {
        const record = this.plugins.get(owner.name);

        if (!record || record.state !== "enabled" || record.owner.generation !== owner.generation) {
          return;
        }

        const scope = {
          id: randomUUID(),
          count: 0,
          send: async (content: string) => {
            await deliver?.(content);
            replies.push(content);
          },
        };
        record.reply = scope;

        try {
          await record.runtime.invoke("plugin.message", { message: payload, scope: scope.id });
        } catch {
          await this.fail(record, "message handler");
        } finally {
          record.reply = undefined;
        }
      })
      .then(() => undefined);

    this.activeDispatch = dispatch;

    try {
      await dispatch;
      return replies;
    } finally {
      this.activeDispatch = undefined;
    }
  }

  public async stop(): Promise<void> {
    this.stopping = true;
    await this.activeDispatch;

    const records = Array.from(this.plugins.values()).reverse();
    await Promise.allSettled(
      records.map(async (record) => {
        const graceful = record.state === "enabled";
        record.state = "disabled";
        this.revoke(record);
        await record.runtime.stop(graceful);
      }),
    );

    this.plugins.clear();
  }

  private async handleRequest(record: PluginRecord, request: Request): Promise<Json> {
    if (request.method !== "message.reply") {
      throw new RpcError(ErrorCode.MethodNotFound, "Unsupported method");
    }

    const scope = record.reply;
    const { content } = request.params;

    if (record.state !== "enabled" || !scope || request.params.scope !== scope.id) {
      throw new RpcError(ErrorCode.Unavailable, "Message scope expired");
    }

    try {
      this.capabilities.require(record.owner.generation, "discord.message.reply");
    } catch {
      throw new RpcError(ErrorCode.PermissionDenied, "Reply capability not granted");
    }

    if (
      typeof content !== "string" ||
      !content.trim() ||
      content.length > 2000 ||
      Object.keys(request.params).length !== 2 ||
      scope.count >= 8
    ) {
      throw new RpcError(ErrorCode.InvalidParams, "Invalid reply or reply limit");
    }

    scope.count += 1;
    await scope.send(content);
    return null;
  }

  private revoke(record: PluginRecord): void {
    record.reply = undefined;
    this.capabilities.revoke(record.owner.generation);
    this.services.revoke(record.owner);
  }

  private async fail(record: PluginRecord, phase: string): Promise<void> {
    record.state = "failed";
    this.revoke(record);
    await record.runtime.stop(false);
    await this.logger.write("error", `Plugin ${phase} failed: ${record.owner.name}`);
  }
}
