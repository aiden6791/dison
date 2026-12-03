import assert from "node:assert/strict";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import { inflateSync, deflateSync } from "node:zlib";

const website = new URL("../apps/website/", import.meta.url);
const dist = new URL("dist/", website);
const metadata = JSON.parse(await readFile(new URL("src/content/metadata.json", website), "utf8"));
const languages = ["en", "ja", "ko", "ru", "es"];
assert.deepEqual(Object.keys(metadata).sort(), [...languages].sort());
const pngSignature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

// Decode the existing 8-bit, non-interlaced RGBA brand favicon without any new dependency.
function decodeRgbaPng(bytes) {
  assert.ok(bytes.subarray(0, 8).equals(pngSignature), "Invalid PNG signature");
  const width = bytes.readUInt32BE(16);
  const height = bytes.readUInt32BE(20);
  assert.ok(width > 0 && height > 0 && width <= 4096 && height <= 4096);
  assert.deepEqual([...bytes.subarray(24, 29)], [8, 6, 0, 0, 0], "Expected an 8-bit RGBA PNG");
  const parts = [];
  for (let i = 8; i + 12 <= bytes.length; ) {
    const length = bytes.readUInt32BE(i);
    const type = bytes.toString("ascii", i + 4, i + 8);
    assert.ok(i + 12 + length <= bytes.length, "Truncated PNG chunk");
    if (type === "IDAT") parts.push(bytes.subarray(i + 8, i + 8 + length));
    i += length + 12;
    if (type === "IEND") break;
  }
  const stride = width * 4;
  const data = inflateSync(Buffer.concat(parts), { maxOutputLength: (stride + 1) * height });
  assert.equal(data.length, (stride + 1) * height);
  const pixels = Buffer.alloc(stride * height);
  function paeth(a, b, c) {
    const p = a + b - c;
    const pa = Math.abs(p - a),
      pb = Math.abs(p - b),
      pc = Math.abs(p - c);
    return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
  }
  for (let y = 0; y < height; y++) {
    const offset = y * (stride + 1);
    const filter = data[offset];
    assert.ok(filter <= 4, "Invalid PNG filter");
    for (let x = 0; x < stride; x++) {
      const position = y * stride + x;
      const a = x >= 4 ? pixels[position - 4] : 0;
      const b = y > 0 ? pixels[position - stride] : 0;
      const c = x >= 4 && y > 0 ? pixels[position - stride - 4] : 0;
      const predictor = [0, a, b, Math.floor((a + b) / 2), paeth(a, b, c)][filter];
      pixels[position] = (data[offset + 1 + x] + predictor) & 255;
    }
  }
  return { width, height, pixels };
}

function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let i = 0; i < 8; i++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  return (crc ^ 0xffffffff) >>> 0;
}
function chunk(type, bytes) {
  const payload = Buffer.concat([Buffer.from(type), bytes]);
  const size = Buffer.alloc(4),
    checksum = Buffer.alloc(4);
  size.writeUInt32BE(bytes.length);
  checksum.writeUInt32BE(crc32(payload));
  return Buffer.concat([size, payload, checksum]);
}

const icon = decodeRgbaPng(await readFile(new URL("public/favicon.png", website)));
let minX = icon.width,
  minY = icon.height,
  maxX = -1,
  maxY = -1;
for (let y = 0; y < icon.height; y++)
  for (let x = 0; x < icon.width; x++) {
    if (icon.pixels[(y * icon.width + x) * 4 + 3] > 8) {
      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      maxX = Math.max(maxX, x);
      maxY = Math.max(maxY, y);
    }
  }
assert.ok(maxX >= minX && maxY >= minY, "Empty logo");
const width = 1200,
  height = 630,
  size = 210;
const cropW = maxX - minX + 1,
  cropH = maxY - minY + 1;
const scale = size / Math.max(cropW, cropH);
const drawW = Math.max(1, Math.round(cropW * scale)),
  drawH = Math.max(1, Math.round(cropH * scale));
const left = Math.floor((width - drawW) / 2),
  top = Math.floor((height - drawH) / 2);
const stride = width * 3 + 1;
const raw = Buffer.alloc(stride * height, 255);
for (let y = 0; y < height; y++) raw[y * stride] = 0;

// Area supersampling with premultiplied alpha, composited on the white canvas.
for (let y = 0; y < drawH; y++)
  for (let x = 0; x < drawW; x++) {
    const rgb = [0, 0, 0];
    for (let sy = 0; sy < 4; sy++)
      for (let sx = 0; sx < 4; sx++) {
        const ix = Math.min(maxX, minX + Math.floor(((x + (sx + 0.5) / 4) * cropW) / drawW));
        const iy = Math.min(maxY, minY + Math.floor(((y + (sy + 0.5) / 4) * cropH) / drawH));
        const p = (iy * icon.width + ix) * 4,
          alpha = icon.pixels[p + 3] / 255;
        for (let c = 0; c < 3; c++) rgb[c] += icon.pixels[p + c] * alpha + 255 * (1 - alpha);
      }
    const dest = (top + y) * stride + 1 + (left + x) * 3;
    for (let c = 0; c < 3; c++) raw[dest + c] = Math.round(rgb[c] / 16);
  }
const header = Buffer.alloc(13);
header.writeUInt32BE(width, 0);
header.writeUInt32BE(height, 4);
header[8] = 8;
header[9] = 2;
const png = Buffer.concat([
  pngSignature,
  chunk("IHDR", header),
  chunk("IDAT", deflateSync(raw, { level: 9 })),
  chunk("IEND", Buffer.alloc(0)),
]);
await mkdir(new URL("og/", dist), { recursive: true });
await writeFile(new URL("og/dison-v1.png", dist), png);

const template = await readFile(new URL("index.html", dist), "utf8");
const escape = (value) =>
  value.replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c],
  );
function meta(html, attribute, key, value) {
  const pattern = new RegExp("<meta\\s+" + attribute + '="' + key + '"\\s+content="[^"]*"\\s*/?>');
  assert.ok(pattern.test(html), "Missing metadata: " + key);
  return html.replace(
    pattern,
    () => "<meta " + attribute + '="' + key + '" content="' + escape(value) + '" />',
  );
}
await mkdir(new URL("_meta/", dist), { recursive: true });
for (const language of languages) {
  const item = metadata[language];
  assert.ok(item.description.trim() && item.locale);
  let html = template.replace(/<html lang="[^"]*">/, '<html lang="' + language + '">');
  for (const [attribute, key, value] of [
    ["name", "description", item.description],
    ["property", "og:description", item.description],
    ["property", "og:locale", item.locale],
    ["property", "og:url", "https://newlines.fun/dison/?lang=" + language],
    ["name", "twitter:description", item.description],
  ])
    html = meta(html, attribute, key, value);
  await writeFile(new URL("_meta/" + language + ".html", dist), html);
  if (language === "en") await writeFile(new URL("index.html", dist), html);
}
console.log("Generated DISON share image (1200x630) and five localized HTML metadata variants.");
