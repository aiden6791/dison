import { open, unlink } from "node:fs/promises";
import { resolve } from "node:path";

export class InstanceLock {
  private held = false;
  private readonly path: string;

  public constructor(root: string) {
    this.path = resolve(root, "runtime", "core.lock");
  }

  public async acquire(): Promise<void> {
    if (this.held) {
      throw new Error("Lock already held");
    }

    let handle;

    try {
      handle = await open(this.path, "wx", 0o600);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "EEXIST") {
        throw new Error(
          "Core lock exists; verify the previous process is stopped before removing runtime/core.lock",
        );
      }

      throw error;
    }

    try {
      await handle.writeFile(
        JSON.stringify({
          pid: process.pid,
          createdAt: new Date().toISOString(),
        }),
      );
    } catch (error) {
      await handle.close();
      await unlink(this.path);
      throw error;
    }

    await handle.close();
    this.held = true;
  }

  public async release(): Promise<void> {
    if (!this.held) {
      return;
    }

    await unlink(this.path);
    this.held = false;
  }
}
