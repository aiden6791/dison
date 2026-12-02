import { AsyncLocalStorage } from "node:async_hooks";

import { ErrorCode, RpcError } from "@dison/protocol";
import type { Json, Params } from "@dison/protocol";

type Invoke = (method: string, params: Params) => Promise<Json>;
const storage = new AsyncLocalStorage<Invoke>();

/** @internal Bind the invocation, never a mutable global scope. */
export function runWithContext<T>(invoke: Invoke, callback: () => Promise<T>): Promise<T> {
  return storage.run(invoke, callback);
}

export async function requestResource(method: string, params: Params): Promise<Json> {
  const invoke = storage.getStore();
  if (!invoke) {
    throw new RpcError(ErrorCode.Unavailable, "No active DISON invocation");
  }
  return invoke(method, params);
}
