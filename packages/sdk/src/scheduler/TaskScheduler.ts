export abstract class Task {
  public abstract run(): void | Promise<void>;
}

export class TaskHandler {
  public constructor(
    private readonly cancelTask: () => void,
    private readonly active: () => boolean,
  ) {}

  public cancel(): void {
    this.cancelTask();
  }

  public isActive(): boolean {
    return this.active();
  }
}

type Scheduled = {
  timer?: ReturnType<typeof setTimeout>;
  cancelled: boolean;
  running?: Promise<void>;
};

export class TaskScheduler {
  private readonly tasks = new Set<Scheduled>();
  private enabled = false;

  public schedule(task: Task, delayMs: number, repeatMs?: number): TaskHandler {
    if (
      !this.enabled ||
      !(task instanceof Task) ||
      this.tasks.size >= 64 ||
      !Number.isSafeInteger(delayMs) ||
      delayMs < 1 ||
      delayMs > 2147483647 ||
      (repeatMs !== undefined &&
        (!Number.isSafeInteger(repeatMs) || repeatMs < 10 || repeatMs > 2147483647))
    ) {
      throw new Error("Invalid task or scheduling unavailable");
    }
    const record: Scheduled = { cancelled: false };
    this.tasks.add(record);
    const cancel = (): void => {
      record.cancelled = true;
      clearTimeout(record.timer);
      if (!record.running) {
        this.tasks.delete(record);
      }
    };
    const tick = (): void => {
      if (record.cancelled) {
        return;
      }
      record.running = Promise.resolve()
        .then(() => task.run())
        .catch(() => {
          cancel();
        })
        .finally(() => {
          record.running = undefined;
          if (record.cancelled || repeatMs === undefined || !this.enabled) {
            this.tasks.delete(record);
          } else {
            record.timer = setTimeout(tick, repeatMs);
          }
        });
    };
    record.timer = setTimeout(tick, delayMs);
    return new TaskHandler(cancel, () => this.tasks.has(record) && !record.cancelled);
  }

  /** @internal */
  public enable(): void {
    this.enabled = true;
  }

  /** @internal */
  public async stop(): Promise<void> {
    this.enabled = false;
    const running: Promise<void>[] = [];
    for (const task of this.tasks) {
      task.cancelled = true;
      clearTimeout(task.timer);
      if (task.running) {
        running.push(task.running);
      }
    }
    await Promise.allSettled(running);
    this.tasks.clear();
  }
}
