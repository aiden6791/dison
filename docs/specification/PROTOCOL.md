# IPC protocol

Restricted JSON-RPC 2.0 over Node IPC with validated envelopes. Requests contain jsonrpc, id, method and params; responses contain result or error; notifications omit id. String IDs, object params, no batches. Version 1, generation handshake, 256 KiB serialized limit, depth 32, 256 pending requests and default 10s timeout. WorkerRuntime limits concurrent reverse requests to 16.

Core derives identity from the process channel. It validates method-specific payloads, capabilities and invocation scope. Resource, reply, modal, gateway-event and service DTOs are bounded. Plugin-local data and logging operations are generation-scoped. No token is sent in payloads. Timeout rejects and removes pending entries; late replies are ignored. Worker exit rejects outstanding requests. Message delivery uses a bounded queue; additional events may be rejected while the dispatcher is busy. Heartbeat and stronger delivery guarantees remain pending.
