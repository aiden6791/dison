import type { Json } from "@dison/protocol";
import type { ResourceOwner } from "../resource/ResourceRegistry.js";
import { RuntimeServices } from "../runtime/RuntimeServices.js";
import type { Logger } from "../logger/Logger.js";
import { WorkerRuntime } from "../runtime/WorkerRuntime.js";
import type { PluginManifest } from "./PluginManifest.js";

type PluginState = "loading" | "loaded" | "enabled" | "failed" | "disabled";

interface PluginRecord {
  readonly runtime: WorkerRuntime;
  state: PluginState;
}

export class PluginManager {
  private readonly plugins = new Map<string, PluginRecord>();

  public constructor(
    private readonly logger: Logger,
    private readonly timeout: number,
    public readonly services = new RuntimeServices(),
  ) {}

  public getStates(): ReadonlyMap<string, PluginState> {
    return new Map(
      Array.from(this.plugins, ([name, record]) => [name, record.state]),
    );
  }

  public async load(manifests: readonly PluginManifest[]): Promise<void> {
    for (const manifest of manifests) {
      let record: PluginRecord | undefined;

      try {
        const runtime = new WorkerRuntime(manifest, this.timeout, () => {
          if (record && record.state !== "disabled") {
            record.state = "failed";
            this.services.revoke({ name: manifest.name, generation: record.runtime.getGeneration() });
          }
        });

        record = { runtime, state: "loading" };
        this.plugins.set(manifest.name, record);

        await runtime.load();
        record.state = "loaded";
      } catch {
        if (record) {
          record.state = "failed";
          await record.runtime.stop(false);
        }

        await this.logger.write("error", `Plugin load failed: ${manifest.name}`);
      }
    }
  }

  public async enable(): Promise<void> {
    for (const [name, record] of this.plugins) {
      if (record.state !== "loaded") {
        continue;
      }

      try {
        await record.runtime.enable();
        record.state = "enabled";
      } catch {
        record.state = "failed";
        await record.runtime.stop(false);
        await this.logger.write("error", `Plugin enable failed: ${name}`);
      }
    }
  }

  public async invoke(owner: ResourceOwner, handler: string, payload: Json): Promise<Json> {
    const record = this.plugins.get(owner.name);

    if (!record || record.state !== "enabled" || record.runtime.getGeneration() !== owner.generation) {
      throw new Error("Plugin generation unavailable");
    }

    return record.runtime.invoke("plugin.invoke", { handler, payload });
  }

  public async dispatchMessage(message: {
    id: string;
    channelId: string;
    content: string;
    authorId: string;
  }): Promise<string[]> {
    const replies: string[] = [];

    for (const [name, record] of this.plugins) {
      if (record.state !== "enabled") {
        continue;
      }

      try {
        const reply = await record.runtime.invoke("plugin.message", { message });

        if (typeof reply === "string" && reply.length > 0 && reply.length <= 2000) {
          replies.push(reply);
        }
      } catch {
        record.state = "failed";
        await record.runtime.stop(false);
        await this.logger.write("error", `Plugin message handler failed: ${name}`);
      }
    }

    return replies;
  }

  public async stop(): Promise<void> {
    const records = Array.from(this.plugins.entries()).reverse();

    await Promise.allSettled(
      records.map(async ([name, record]) => {
        this.services.revoke({ name, generation: record.runtime.getGeneration() });
        const graceful = record.state === "enabled";
        record.state = "disabled";
        await record.runtime.stop(graceful);
      }),
    );

    this.plugins.clear();
  }
}
