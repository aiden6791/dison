export const PROTOCOL_VERSION = 1;
export const MAX_PAYLOAD_BYTES = 262144;

export const ErrorCode = {
  InvalidRequest: -32600,
  MethodNotFound: -32601,
  InvalidParams: -32602,
  Internal: -32603,
  PermissionDenied: -32001,
  Timeout: -32002,
  Unavailable: -32003,
  IncompatibleVersion: -32004,
  Overloaded: -32005,
  Conflict: -32006,
} as const;
