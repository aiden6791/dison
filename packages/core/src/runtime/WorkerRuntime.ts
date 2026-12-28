import { fork } from "node:child_process";
import type { ChildProcess } from "node:child_process";
import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";

import { DiscordAPIError } from "discord.js";
import {
  ErrorCode,
  PROTOCOL_VERSION,
  RequestTracker,
  RpcError,
  parseEnvelope,
  parseWorkerRegistration,
} from "@dison/protocol";
import type { Envelope, Json, Params, Request, WorkerRegistration } from "@dison/protocol";

import type { PluginManifest } from "../plugin/PluginManifest.js";

/** Core messages are fixed text; failures inside a plugin or dependency stay in the Core log. */
function rejection(error: unknown): { code: number; message: string } {
  if (error instanceof RpcError && error.code !== ErrorCode.Internal) {
    return { code: error.code, message: error.message };
  }
  return {
    code: ErrorCode.Internal,
    message:
      error instanceof DiscordAPIError
        ? `Discord rejected the request (code ${error.code})`
        : "Core request failed",
  };
}

const MAX_REVERSE_REQUESTS = 16;

export class WorkerRuntime {
  private readonly child: ChildProcess;
  private readonly requests: RequestTracker;
  private readonly exited: Promise<void>;
  private readonly generation = randomUUID();
  private readonly reverseRequests = new Set<string>();
  private shutdown?: Promise<void>;

  public constructor(
    manifest: PluginManifest,
    timeout: number,
    onExit: () => void,
    onRequest: (request: Request) => Promise<Json>,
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
      this.transmit(message);
    }, timeout);

    this.exited = new Promise((resolve) => {
      this.child.once("close", () => {
        this.requests.close();
        this.reverseRequests.clear();
        try {
          onExit();
        } finally {
          resolve();
        }
      });
    });

    this.child.on("error", () => this.terminate());
    this.child.on("disconnect", () => this.requests.close());

    this.child.on("message", (input) => {
      try {
        const message = parseEnvelope(input);

        if ("method" in message) {
          if (
            !("id" in message) ||
            this.reverseRequests.has(message.id) ||
            this.reverseRequests.size >= MAX_REVERSE_REQUESTS
          ) {
            throw new Error("Invalid or excessive reverse requests");
          }

          this.reverseRequests.add(message.id);
          void this.respond(message, onRequest);
          return;
        }

        this.requests.receive(message);
      } catch {
        this.terminate();
      }
    });
  }

  private terminate(): void {
    this.requests.close();

    if (this.child.exitCode === null && this.child.signalCode === null) {
      this.child.kill("SIGKILL");
    }
  }

  private transmit(message: Envelope): void {
    if (!this.child.connected) {
      this.terminate();
      return;
    }

    try {
      this.child.send(message, (error) => {
        if (error) {
          this.terminate();
        }
      });
    } catch {
      this.terminate();
    }
  }

  private async respond(
    request: Request,
    handler: (request: Request) => Promise<Json>,
  ): Promise<void> {
    try {
      const result = await handler(request);
      this.transmit(parseEnvelope({ jsonrpc: "2.0", id: request.id, result }));
    } catch (error) {
      this.transmit({
        jsonrpc: "2.0",
        id: request.id,
        error: rejection(error),
      });
    } finally {
      this.reverseRequests.delete(request.id);
    }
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

  public async enable(): Promise<WorkerRegistration> {
    return parseWorkerRegistration(await this.requests.request("plugin.enable", {}));
  }

  public stop(graceful: boolean): Promise<void> {
    if (this.shutdown) {
      if (!graceful) {
        this.terminate();
      }
      return this.shutdown;
    }

    this.shutdown = this.shutdownWorker(graceful);
    return this.shutdown;
  }

  private async shutdownWorker(graceful: boolean): Promise<void> {
    try {
      if (graceful && this.child.connected) {
        await this.requests.request("plugin.disable", {});
      }
    } finally {
      this.terminate();
      await this.exited;
    }
  }
}
