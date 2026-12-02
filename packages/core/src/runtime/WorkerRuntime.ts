import { fork } from "node:child_process";
import type { ChildProcess } from "node:child_process";
import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";

import { RequestTracker, PROTOCOL_VERSION } from "@dison/protocol";
import type { Json, Params } from "@dison/protocol";
import type { PluginManifest } from "../plugin/PluginManifest.js";

export class WorkerRuntime {
  private readonly child: ChildProcess;
  private readonly requests: RequestTracker;
  private readonly exited: Promise<void>;
  private readonly generation = randomUUID();

  public constructor(
    manifest: PluginManifest,
    timeout: number,
    onExit: () => void,
  ) {
    this.child = fork(
      fileURLToPath(new URL("./worker.js", import.meta.url)),
      [manifest.entry, this.generation],
      {
        env: {},
        execArgv: [],
        stdio: ["ignore", "ignore", "ignore", "ipc"],
      },
    );

    this.requests = new RequestTracker((message) => {
      this.child.send(message, (error) => {
        if (error) {
          this.requests.close();
        }
      });
    }, timeout);

    this.exited = new Promise((resolve) => {
      this.child.once("close", () => {
        this.requests.close();
        onExit();
        resolve();
      });
    });

    this.child.on("error", () => this.requests.close());

    this.child.on("message", (message) => {
      try {
        this.requests.receive(message);
      } catch {
        this.requests.close();
        this.child.kill("SIGKILL");
      }
    });
  }

  public getGeneration(): string {
    return this.generation;
  }

  public async invoke(method: string, params: Params): Promise<Json> {
    return this.requests.request(method, params);
  }

  public async load(): Promise<void> {
    await this.requests.request("runtime.handshake", {
      version: PROTOCOL_VERSION,
      generation: this.generation,
    });

    await this.requests.request("plugin.load", {});
  }

  public async enable(): Promise<void> {
    await this.requests.request("plugin.enable", {});
  }

  public async stop(graceful: boolean): Promise<void> {
    try {
      if (graceful && this.child.connected) {
        await this.requests.request("plugin.disable", {});
      }
    } finally {
      this.requests.close();
      this.child.kill("SIGKILL");
      await this.exited;
    }
  }
}
