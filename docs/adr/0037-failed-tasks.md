# ADR 0037 — Failed tasks are logged and repeating tasks continue

Previously a rejected task was canceled without a log entry, so one network error could silently end a daily job. The scheduler now writes the task class name and error message to the plugin log. A repeating task runs again after its normal interval; a one-shot task ends and is not retried. Each task writes at most one failure line per minute. A task that must stop after an error cancels its own TaskHandler.
