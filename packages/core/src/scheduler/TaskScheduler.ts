import type { ResourceOwner } from "../resource/ResourceRegistry.js";

interface ScheduledTask {
  readonly owner: ResourceOwner;
  readonly timer: ReturnType<typeof setTimeout>;
}

export class TaskScheduler {
  private readonly tasks = new Map<string, ScheduledTask>();

  public schedule(
    owner: ResourceOwner,
    id: string,
    delay: number,
    execute: () => Promise<void>,
    onError: (error: unknown) => void,
  ): void {
    if (!Number.isSafeInteger(delay) || delay < 1 || delay > 2147483647) {
      throw new RangeError("Invalid task delay");
    }

    const key = `${owner.generation}:${id}`;

    if (this.tasks.has(key) || this.tasks.size >= 1024) {
      throw new Error("Task already registered or capacity exceeded");
    }

    const timer = setTimeout(() => {
      this.tasks.delete(key);
      void Promise.resolve().then(execute).catch(onError);
    }, delay);

    this.tasks.set(key, { owner, timer });
  }

  public revoke(owner: ResourceOwner): void {
    for (const [key, task] of this.tasks) {
      if (task.owner.generation === owner.generation) {
        clearTimeout(task.timer);
        this.tasks.delete(key);
      }
    }
  }
}
