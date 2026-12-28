# ADR 0036 — Handler errors keep the plugin running

An error thrown by a message, event or interaction handler is logged and ends only that invocation. The worker answered, so it stays enabled with its state, commands and tasks; the failed call is not retried. Previously one uncaught error stopped the whole plugin until an operator reloaded it. A denied capability is such an error: the operation is still refused, but the plugin keeps running.

A handler that exceeds requestTimeoutMs, or a worker that exits, still fails the plugin and stops the worker. Both now use the bounded recovery policy of ADR 0015, so repeated hangs end in quarantine. Failures in onLoad and onEnable are unchanged.
