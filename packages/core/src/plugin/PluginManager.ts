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

  public async stop(): Promise<void> {
    const records = Array.from(this.plugins.values()).reverse();

    await Promise.allSettled(
      records.map(async (record) => {
        const graceful = record.state === "enabled";
        record.state = "disabled";
        await record.runtime.stop(graceful);
      }),
    );

    this.plugins.clear();
  }
}
