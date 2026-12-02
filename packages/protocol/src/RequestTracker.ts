import { ErrorCode } from "./constants.js";
import { RpcError } from "./RpcError.js";
import type { Envelope, Json, Params } from "./types.js";
import { parseEnvelope } from "./validation.js";

export type Send = (message: Envelope) => void;

interface PendingRequest {
  resolve: (value: Json) => void;
  reject: (error: Error) => void;
  timer: ReturnType<typeof setTimeout>;
}

export class RequestTracker {
  private readonly pending = new Map<string, PendingRequest>();
  private sequence = 0;
  private closed = false;

  public constructor(
    private readonly send: Send,
    private readonly timeoutMs = 10000,
    private readonly limit = 256,
  ) {
    if (
      !Number.isSafeInteger(timeoutMs) ||
      timeoutMs < 1 ||
      !Number.isSafeInteger(limit) ||
      limit < 1
    ) {
      throw new RangeError("Invalid limits");
    }
  }

  public get size(): number {
    return this.pending.size;
  }

  public request(method: string, params: Params): Promise<Json> {
    if (this.closed) {
      return Promise.reject(new RpcError(ErrorCode.Unavailable, "Transport closed"));
    }

    if (this.pending.size >= this.limit) {
      return Promise.reject(new RpcError(ErrorCode.Overloaded, "Pending limit"));
    }

    const id = String(++this.sequence);

    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new RpcError(ErrorCode.Timeout, "Request timed out"));
      }, this.timeoutMs);

      this.pending.set(id, { resolve, reject, timer });

      try {
        this.send(parseEnvelope({ jsonrpc: "2.0", id, method, params }));
      } catch (error) {
        clearTimeout(timer);
        this.pending.delete(id);
        reject(error);
      }
    });
  }

  public receive(input: unknown): boolean {
    const response = parseEnvelope(input);

    if ("method" in response) {
      return false;
    }

    const pending = this.pending.get(response.id);

    if (!pending) {
      return false;
    }

    this.pending.delete(response.id);
    clearTimeout(pending.timer);

    if ("error" in response) {
      pending.reject(new RpcError(response.error.code, response.error.message));
    } else {
      pending.resolve(response.result);
    }

    return true;
  }

  public close(): void {
    this.closed = true;

    for (const pending of this.pending.values()) {
      clearTimeout(pending.timer);
      pending.reject(new RpcError(ErrorCode.Unavailable, "Transport closed"));
    }

    this.pending.clear();
  }
}
