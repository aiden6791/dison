# ADR 0033 — ClosureTask and AsyncTask

ClosureTask wraps a callback as a Task for schedule(). AsyncTask<T> is one-shot work submitted with TaskScheduler.submitAsync(): onRun produces a result, then onCompletion(result) or onError(error) runs. Both share the existing 64-task bound, start on the next timer tick and are drained on disable. Completion and error callbacks are skipped once the handle is canceled or the plugin is disabled. A rejected onCompletion or onError, or a rejected onRun without onError, is logged as for Task (ADR 0037).

AsyncTask runs in the same plugin worker. It is not a separate thread and does not offload CPU-bound work. Existing Task, TaskHandler and schedule() contracts are unchanged.
