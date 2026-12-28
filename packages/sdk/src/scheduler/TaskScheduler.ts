export abstract class Task {
  public abstract run(): void | Promise<void>;
}

/** Task backed by a callback, for work that does not need its own class. */
export class ClosureTask extends Task {
  public constructor(private readonly callback: () => void | Promise<void>) {
    super();
  }

  public run(): void | Promise<void> {
    return this.callback();
  }
}

/**
 * One-shot asynchronous work with a result. onRun executes in the same plugin worker;
 * this is not a separate thread. onCompletion and onError run only while the task is
 * still active, so they are skipped after cancellation or plugin disable.
 */
export abstract class AsyncTask<T = void> {
  public abstract onRun(): Promise<T>;

  public onCompletion?(result: T): void | Promise<void>;

  public onError?(error: unknown): void | Promise<void>;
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
  nextReport?: number;
};

export class TaskScheduler {
  private readonly tasks = new Set<Scheduled>();
  private enabled = false;

  public constructor(
    private readonly report: (message: string) => Promise<void> = async () => {},
  ) {}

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
        .catch((error: unknown) => this.reportFailure(record, task, error))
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

  /**
   * Start an AsyncTask on the next timer tick. It shares the 64-task bound and is
   * drained on disable like scheduled tasks.
   */
  public submitAsync<T>(task: AsyncTask<T>): TaskHandler {
    if (!(task instanceof AsyncTask)) {
      throw new Error("Invalid task or scheduling unavailable");
    }
    const handler = this.schedule(
      new ClosureTask(async () => {
        let result: T;
        try {
          result = await task.onRun();
        } catch (error) {
          if (!handler.isActive()) {
            return;
          }
          if (!task.onError) {
            throw error;
          }
          await task.onError(error);
          return;
        }
        if (handler.isActive()) {
          await task.onCompletion?.(result);
        }
      }),
      1,
    );
    return handler;
  }

  /** At most one line per minute for each task, so a fast repeating failure cannot flood the log. */
  private async reportFailure(record: Scheduled, task: Task, error: unknown): Promise<void> {
    if (record.nextReport !== undefined && performance.now() < record.nextReport) {
      return;
    }
    record.nextReport = performance.now() + 60000;
    const reason = error instanceof Error ? error.message || error.name : "Unknown error";
    const message = `Task ${task.constructor.name} failed: ${reason}`;
    await this.report(message.replace(/\s+/g, " ").slice(0, 500)).catch(() => {});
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
