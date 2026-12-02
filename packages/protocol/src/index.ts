export const PROTOCOL_VERSION = 1;
export const MAX_PAYLOAD_BYTES = 262144;
export const ErrorCode = { InvalidRequest: -32600, MethodNotFound: -32601, InvalidParams: -32602, Internal: -32603, PermissionDenied: -32001, Timeout: -32002, Unavailable: -32003, IncompatibleVersion: -32004, Overloaded: -32005 } as const;
export type Json = null | boolean | number | string | Json[] | { [key: string]: Json };
export type Params = { [key: string]: Json };
export type Request = { jsonrpc: '2.0'; id: string; method: string; params: Params };
export type Notification = Omit<Request, 'id'>;
export type Response = { jsonrpc: '2.0'; id: string } & ({ result: Json } | { error: { code: number; message: string } });
export type Envelope = Request | Notification | Response;
export interface UserDTO { id: string; username: string; bot: boolean }
export interface GuildDTO { id: string; name: string }
export interface MessageDTO { id: string; channelId: string; guildId: string | null; content: string; author: UserDTO }
export class RpcError extends Error { constructor(public readonly code: number, message: string) { super(message); this.name = 'RpcError'; } }
function record(v: unknown): v is Record<string, unknown> { return typeof v === 'object' && v !== null && !Array.isArray(v) && (Object.getPrototypeOf(v) === Object.prototype || Object.getPrototypeOf(v) === null); }
function json(v: unknown, depth = 0): v is Json { if (depth > 32) return false; if (v === null || typeof v === 'string' || typeof v === 'boolean') return true; if (typeof v === 'number') return Number.isFinite(v); if (Array.isArray(v)) return v.every(x => json(x, depth + 1)); return record(v) && Object.values(v).every(x => json(x, depth + 1)); }
function exact(v: Record<string, unknown>, keys: string[]): boolean { return Object.keys(v).length === keys.length && keys.every(k => Object.hasOwn(v,k)); }
export function parseEnvelope(v: unknown): Envelope {
  const invalid = () => new RpcError(ErrorCode.InvalidRequest, 'Invalid envelope');
  if (!record(v) || !json(v) || new TextEncoder().encode(JSON.stringify(v)).length > MAX_PAYLOAD_BYTES || v.jsonrpc !== '2.0') throw invalid();
  const hasId = Object.hasOwn(v, 'id');
  if (hasId && (typeof v.id !== 'string' || !v.id || v.id.length > 128)) throw invalid();
  if (Object.hasOwn(v,'method')) {
    if (!exact(v, hasId ? ['jsonrpc','id','method','params'] : ['jsonrpc','method','params']) || typeof v.method !== 'string' || !/^[a-z][a-zA-Z0-9.]{0,127}$/.test(v.method) || !record(v.params)) throw invalid();
  } else if (!hasId || !(exact(v,['jsonrpc','id','result']) || (exact(v,['jsonrpc','id','error']) && record(v.error) && exact(v.error,['code','message']) && Number.isSafeInteger(v.error.code) && typeof v.error.message === 'string'))) throw invalid();
  return v as Envelope;
}
export function validateHandshake(params: Params, generation: string): void {
  if (!exact(params,['version','generation']) || params.generation !== generation) throw new RpcError(ErrorCode.InvalidParams,'Invalid handshake');
  if (params.version !== PROTOCOL_VERSION) throw new RpcError(ErrorCode.IncompatibleVersion,'Unsupported protocol');
}
export type Send = (message: Envelope) => void;
export class RequestTracker {
  private pending = new Map<string, { resolve: (v: Json) => void; reject: (e: Error) => void; timer: ReturnType<typeof setTimeout> }>();
  private sequence = 0;
  private closed = false;
  constructor(private readonly send: Send, private readonly timeoutMs = 10000, private readonly limit = 256) { if (!Number.isSafeInteger(timeoutMs) || timeoutMs < 1 || !Number.isSafeInteger(limit) || limit < 1) throw new RangeError('Invalid limits'); }
  request(method: string, params: Params): Promise<Json> {
    if (this.closed) return Promise.reject(new RpcError(ErrorCode.Unavailable,'Transport closed'));
    if (this.pending.size >= this.limit) return Promise.reject(new RpcError(ErrorCode.Overloaded,'Pending limit'));
    const id = String(++this.sequence);
    return new Promise((resolve,reject) => {
      const timer = setTimeout(() => { this.pending.delete(id); reject(new RpcError(ErrorCode.Timeout,'Request timed out')); },this.timeoutMs);
      this.pending.set(id,{resolve,reject,timer});
      try { this.send(parseEnvelope({jsonrpc:'2.0',id,method,params})); } catch(e) { clearTimeout(timer); this.pending.delete(id); reject(e); }
    });
  }
  receive(input: unknown): boolean {
    const v = parseEnvelope(input);
    if ('method' in v) return false;
    const p = this.pending.get(v.id); if (!p) return false;
    this.pending.delete(v.id); clearTimeout(p.timer);
    if ('error' in v) p.reject(new RpcError(v.error.code,v.error.message)); else p.resolve(v.result);
    return true;
  }
  close(): void { this.closed = true; for (const p of this.pending.values()) { clearTimeout(p.timer); p.reject(new RpcError(ErrorCode.Unavailable,'Transport closed')); } this.pending.clear(); }
  get size(): number { return this.pending.size; }
}
export function authorizeMethod(method: string, allowed: ReadonlyMap<string, string | null>, capabilities: ReadonlySet<string>): void {
  if (!allowed.has(method)) throw new RpcError(ErrorCode.MethodNotFound,'Unknown method');
  const capability = allowed.get(method); if (capability && !capabilities.has(capability)) throw new RpcError(ErrorCode.PermissionDenied,'Permission denied');
}
