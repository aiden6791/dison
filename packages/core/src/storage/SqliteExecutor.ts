import { Worker } from "node:worker_threads";

import { ErrorCode, RpcError } from "@dison/protocol";
import type { Json } from "@dison/protocol";

import type { Entry, Operation, Step } from "./StorageContract.js";

interface Pending {
  resolve: (value: Json) => void;
  reject: (error: Error) => void;
}

type Reply = { id: number; ok: true; value: Json } | { id: number; ok: false; code: number };

export class SqliteExecutor {
  private worker?: Worker;
  private readonly pending = new Map<number, Pending>();
  private nextId = 0;
  private closed = false;
  private closeTask?: Promise<void>;

  public constructor(private readonly root: string) {}

  private getWorker(): Worker {
    if (this.closed) {
      throw new RpcError(ErrorCode.Unavailable, "SQLite storage closed");
    }
    if (this.worker) {
      return this.worker;
    }
    const worker = new Worker(new URL("./SqliteWorker.js", import.meta.url), {
      workerData: this.root,
      execArgv: [],
    });
    this.worker = worker;
    worker.on("message", (reply: Reply) => {
      if (this.worker !== worker) {
        return;
      }
      const pending = this.pending.get(reply.id);
      if (!pending) {
        return;
      }
      this.pending.delete(reply.id);
      if (reply.ok) {
        pending.resolve(reply.value);
      } else {
        pending.reject(new RpcError(reply.code, "SQLite storage operation failed"));
      }
      if (this.pending.size === 0) {
        worker.unref();
      }
    });
    worker.on("error", () => {
      this.fail(worker);
      void worker.terminate().catch(() => {});
    });
    worker.on("exit", () => this.fail(worker));
    worker.unref();
    return worker;
  }

  private fail(worker: Worker): void {
    if (this.worker !== worker) {
      return;
    }
    this.worker = undefined;
    for (const pending of this.pending.values()) {
      pending.reject(new RpcError(ErrorCode.Unavailable, "SQLite worker unavailable"));
    }
    this.pending.clear();
  }

  public async execute(
    plugin: string,
    operation: Operation,
    key: string,
    encoded: string,
    entries: Entry[],
    steps: Step[],
  ): Promise<Json> {
    const worker = this.getWorker();
    const id = ++this.nextId;
    worker.ref();
    return new Promise<Json>((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      try {
        worker.postMessage({ id, plugin, operation, key, encoded, entries, steps });
      } catch {
        this.pending.delete(id);
        if (this.pending.size === 0) {
          worker.unref();
        }
        reject(new RpcError(ErrorCode.Unavailable, "SQLite worker unavailable"));
      }
    });
  }

  public close(): Promise<void> {
    if (!this.closeTask) {
      this.closed = true;
      const worker = this.worker;
      this.closeTask = (async () => {
        if (worker) {
          this.fail(worker);
          await worker.terminate();
        }
      })();
    }
    return this.closeTask;
  }
}
