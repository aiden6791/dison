import { inflateRawSync } from "node:zlib";

export const MAX_ARCHIVE_BYTES = 32 * 1024 * 1024;
const MAX_ENTRIES = 512;
const MAX_FILE_BYTES = 8 * 1024 * 1024;
const UTF8 = 0x800;

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) {
      crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

export function checkArchivePath(path: string): void {
  if (
    path.length > 240 ||
    !path
      .split("/")
      .every(
        (part) =>
          /^[A-Za-z0-9_][A-Za-z0-9_.-]{0,79}$/.test(part) &&
          !part.endsWith(".") &&
          !/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(part),
      )
  ) {
    throw new Error("Unsafe archive path");
  }
}

function checkNames(names: string[]): void {
  const seen = new Map<string, string>();
  const files = new Set(names.map((name) => name.toLowerCase()));
  if (files.size !== names.length) {
    throw new Error("Duplicate archive path");
  }
  for (const name of names) {
    checkArchivePath(name);
    const parts = name.split("/");
    for (let index = 1; index <= parts.length; index++) {
      const prefix = parts.slice(0, index).join("/");
      const key = prefix.toLowerCase();
      if ((seen.has(key) && seen.get(key) !== prefix) || (index < parts.length && files.has(key))) {
        throw new Error("Conflicting archive paths");
      }
      seen.set(key, prefix);
    }
  }
}

export function encodeZip(entries: ReadonlyMap<string, Buffer>): Buffer {
  checkNames([...entries.keys()]);
  if (entries.size < 1 || entries.size > MAX_ENTRIES) {
    throw new Error("Archive entry limit");
  }
  const locals: Buffer[] = [];
  const central: Buffer[] = [];
  let offset = 0;
  let total = 0;
  for (const [path, bytes] of [...entries].sort(([a], [b]) => a.localeCompare(b, "en"))) {
    total += bytes.length;
    if (bytes.length > MAX_FILE_BYTES || total > MAX_ARCHIVE_BYTES) {
      throw new Error("Archive size limit");
    }
    const name = Buffer.from(path);
    const crc = crc32(bytes);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(UTF8, 6);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(bytes.length, 18);
    local.writeUInt32LE(bytes.length, 22);
    local.writeUInt16LE(name.length, 26);
    const record = Buffer.alloc(46);
    record.writeUInt32LE(0x02014b50, 0);
    record.writeUInt16LE(0x314, 4);
    record.writeUInt16LE(20, 6);
    record.writeUInt16LE(UTF8, 8);
    record.writeUInt32LE(crc, 16);
    record.writeUInt32LE(bytes.length, 20);
    record.writeUInt32LE(bytes.length, 24);
    record.writeUInt16LE(name.length, 28);
    record.writeUInt32LE(0x81a40000, 38);
    record.writeUInt32LE(offset, 42);
    locals.push(local, name, bytes);
    central.push(record, name);
    offset += local.length + name.length + bytes.length;
  }
  const directory = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(entries.size, 8);
  end.writeUInt16LE(entries.size, 10);
  end.writeUInt32LE(directory.length, 12);
  end.writeUInt32LE(offset, 16);
  if (offset + directory.length + end.length > MAX_ARCHIVE_BYTES) {
    throw new Error("Archive size limit");
  }
  return Buffer.concat([...locals, directory, end]);
}

export function decodeZip(bytes: Buffer): Map<string, Buffer> {
  if (bytes.length < 22 || bytes.length > MAX_ARCHIVE_BYTES) {
    throw new Error("Invalid archive size");
  }
  const end = bytes.length - 22;
  const count = bytes.readUInt16LE(end + 10);
  const start = bytes.readUInt32LE(end + 16);
  const size = bytes.readUInt32LE(end + 12);
  if (
    bytes.readUInt32LE(end) !== 0x06054b50 ||
    bytes.readUInt32LE(end + 4) !== 0 ||
    bytes.readUInt16LE(end + 8) !== count ||
    bytes.readUInt16LE(end + 20) !== 0 ||
    count < 1 ||
    count > MAX_ENTRIES ||
    start + size !== end
  ) {
    throw new Error("Unsupported ZIP directory");
  }
  const entries = new Map<string, Buffer>();
  const spans: Array<[number, number]> = [];
  let cursor = start;
  let total = 0;
  for (let index = 0; index < count; index++) {
    if (cursor + 46 > end || bytes.readUInt32LE(cursor) !== 0x02014b50) {
      throw new Error("Invalid ZIP entry");
    }
    const flags = bytes.readUInt16LE(cursor + 8);
    const method = bytes.readUInt16LE(cursor + 10);
    const crc = bytes.readUInt32LE(cursor + 16);
    const compressed = bytes.readUInt32LE(cursor + 20);
    const plain = bytes.readUInt32LE(cursor + 24);
    const nameLength = bytes.readUInt16LE(cursor + 28);
    const attributes = bytes.readUInt32LE(cursor + 38);
    const mode = (attributes >>> 16) & 0xf000;
    const local = bytes.readUInt32LE(cursor + 42);
    total += plain;
    if (
      (flags !== 0 && flags !== UTF8) ||
      (method !== 0 && method !== 8) ||
      (mode !== 0 && mode !== 0x8000) ||
      (attributes & 0x10) !== 0 ||
      bytes.readUInt16LE(cursor + 30) !== 0 ||
      bytes.readUInt16LE(cursor + 32) !== 0 ||
      bytes.readUInt16LE(cursor + 34) !== 0 ||
      nameLength < 1 ||
      cursor + 46 + nameLength > end ||
      plain > MAX_FILE_BYTES ||
      total > MAX_ARCHIVE_BYTES ||
      plain > Math.max(compressed, 1) * 100 ||
      local + 30 > start ||
      bytes.readUInt32LE(local) !== 0x04034b50
    ) {
      throw new Error("Unsafe or unsupported ZIP entry");
    }
    const nameBytes = bytes.subarray(cursor + 46, cursor + 46 + nameLength);
    const path = nameBytes.toString("utf8");
    checkArchivePath(path);
    if (!Buffer.from(path).equals(nameBytes) || entries.has(path)) {
      throw new Error("Invalid or duplicate ZIP name");
    }
    const dataStart = local + 30 + nameLength;
    const dataEnd = dataStart + compressed;
    if (
      dataEnd > start ||
      bytes.readUInt16LE(local + 6) !== flags ||
      bytes.readUInt16LE(local + 8) !== method ||
      bytes.readUInt32LE(local + 14) !== crc ||
      bytes.readUInt32LE(local + 18) !== compressed ||
      bytes.readUInt32LE(local + 22) !== plain ||
      bytes.readUInt16LE(local + 26) !== nameLength ||
      bytes.readUInt16LE(local + 28) !== 0 ||
      !bytes.subarray(local + 30, dataStart).equals(nameBytes)
    ) {
      throw new Error("ZIP local header mismatch");
    }
    const raw = bytes.subarray(dataStart, dataEnd);
    const output =
      method === 0
        ? Buffer.from(raw)
        : inflateRawSync(raw, { maxOutputLength: Math.max(plain, 1) });
    if (output.length !== plain || crc32(output) !== crc) {
      throw new Error("ZIP content integrity mismatch");
    }
    entries.set(path, output);
    spans.push([local, dataEnd]);
    cursor += 46 + nameLength;
  }
  if (cursor !== end) {
    throw new Error("Unexpected ZIP central data");
  }
  let expected = 0;
  for (const [from, to] of spans.sort((a, b) => a[0] - b[0])) {
    if (from !== expected) {
      throw new Error("Overlapping or hidden ZIP data");
    }
    expected = to;
  }
  if (expected !== start) {
    throw new Error("Unexpected ZIP local data");
  }
  checkNames([...entries.keys()]);
  return entries;
}
