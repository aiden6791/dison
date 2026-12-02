import type { Json, Params } from "@dison/protocol";

type Invoke = (method: string, params: Params) => Promise<Json>;

export type StorageTransactionOperation =
  | { op: "set" | "expect"; key: string; value: Json }
  | { op: "delete" | "expectMissing"; key: string };

export interface StorageSnapshot {
  version: number;
  values: Record<string, Json>;
}

export class SqlStorage {
  public constructor(private readonly invoke: Invoke) {}

  public async get(key: string): Promise<Json> {
    return this.invoke("plugin.storage.get", { key });
  }

  public async set(key: string, value: Json): Promise<void> {
    await this.invoke("plugin.storage.set", { key, value });
  }

  public async delete(key: string): Promise<void> {
    await this.invoke("plugin.storage.delete", { key });
  }

  public async setDefault(key: string, value: Json): Promise<Json> {
    return this.invoke("plugin.storage.default", { key, value });
  }

  public async has(key: string): Promise<boolean> {
    return (await this.invoke("plugin.storage.has", { key })) === true;
  }

  /** Apply ordered operations atomically; a failed expectation rolls back every write. */
  public async transaction(operations: readonly StorageTransactionOperation[]): Promise<void> {
    const result = await this.invoke("plugin.storage.transaction", {
      operations: operations.map((operation) => ({ ...operation })),
    });
    if (result !== null) {
      throw new Error("Invalid transaction result");
    }
  }

  public async getVersion(): Promise<number> {
    const value = await this.invoke("plugin.storage.version", {});
    if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 0) {
      throw new Error("Invalid storage version");
    }
    return value;
  }

  /** Apply the next version once, atomically with its data changes. */
  public async migrate(
    version: number,
    operations: readonly StorageTransactionOperation[],
  ): Promise<boolean> {
    const result = await this.invoke("plugin.storage.migrate", {
      version,
      operations: operations.map((operation) => ({ ...operation })),
    });
    if (typeof result !== "boolean") {
      throw new Error("Invalid migration response");
    }
    return result;
  }

  public async exportSnapshot(): Promise<StorageSnapshot> {
    const result = await this.invoke("plugin.storage.snapshot", {});
    if (
      !result ||
      typeof result !== "object" ||
      Array.isArray(result) ||
      typeof result.version !== "number" ||
      !result.values ||
      typeof result.values !== "object" ||
      Array.isArray(result.values)
    ) {
      throw new Error("Invalid storage snapshot");
    }
    return { version: result.version, values: result.values };
  }

  public async restoreSnapshot(snapshot: StorageSnapshot): Promise<void> {
    await this.invoke("plugin.storage.restore", {
      snapshot: { version: snapshot.version, values: snapshot.values },
    });
  }

  /** Copy existing JSON data without removing it or overwriting SQL keys. */
  public async importData(): Promise<number> {
    const count = await this.invoke("plugin.storage.import", {});
    if (typeof count !== "number" || !Number.isSafeInteger(count) || count < 0) {
      throw new Error("Invalid import result");
    }
    return count;
  }
}
