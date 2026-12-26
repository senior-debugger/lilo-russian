import { deflateSync, inflateSync } from "node:zlib";
import type { ImageDataLike } from "../../src/autodigitize/types";

const crcTable = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

const crc32 = (buf: Uint8Array): number => {
  let c = 0xffffffff;
  for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};

function chunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  const dv = new DataView(out.buffer);
  dv.setUint32(0, data.length);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  dv.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)));
  return out;
}

/** Minimal deterministic RGBA PNG encoder (8-bit, no interlace, filter 0). */
export function encodePng(width: number, height: number, rgba: Uint8Array | Uint8ClampedArray): Uint8Array {
  const raw = new Uint8Array((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (width * 4 + 1)] = 0;
    raw.set(rgba.subarray(y * width * 4, (y + 1) * width * 4), y * (width * 4 + 1) + 1);
  }
  const ihdr = new Uint8Array(13);
  const dv = new DataView(ihdr.buffer);
  dv.setUint32(0, width);
  dv.setUint32(4, height);
  ihdr[8] = 8;
  ihdr[9] = 6; // RGBA
  const parts = [
    Uint8Array.of(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw, { level: 9 })),
    chunk("IEND", new Uint8Array(0)),
  ];
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

function readChunk(buf: Uint8Array, at: number): { type: string; data: Uint8Array; next: number } | null {
  if (at + 8 > buf.length) return null;
  const dv = new DataView(buf.buffer, buf.byteOffset + at);
  const len = dv.getUint32(0);
  const type = String.fromCharCode(buf[at + 4], buf[at + 5], buf[at + 6], buf[at + 7]);
  const data = buf.subarray(at + 8, at + 8 + len);
  return { type, data, next: at + 12 + len };
}

function paeth(a: number, b: number, c: number): number {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  if (pb <= pc) return b;
  return c;
}

function unfilterScanline(filter: number, row: Uint8Array, bpp: number, prev: Uint8Array | null): Uint8Array {
  const out = new Uint8Array(row.length);
  for (let i = 0; i < row.length; i++) {
    const left = i >= bpp ? out[i - bpp] : 0;
    const up = prev ? prev[i] : 0;
    const upLeft = prev && i >= bpp ? prev[i - bpp] : 0;
    let v = row[i];
    if (filter === 1) v = (v + left) & 0xff;
    else if (filter === 2) v = (v + up) & 0xff;
    else if (filter === 3) v = (v + Math.floor((left + up) / 2)) & 0xff;
    else if (filter === 4) v = (v + paeth(left, up, upLeft)) & 0xff;
    out[i] = v;
  }
  return out;
}

/** Decode 8-bit RGB/RGBA PNG (interlace not supported). */
export function decodePng(bytes: Uint8Array): ImageDataLike {
  const sig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  for (let i = 0; i < sig.length; i++) if (bytes[i] !== sig[i]) throw new Error("Not a PNG");
  const idats: Uint8Array[] = [];
  let width = 0;
  let height = 0;
  let colorType = 0;
  for (let at = 8; at < bytes.length; ) {
    const ch = readChunk(bytes, at);
    if (!ch) break;
    if (ch.type === "IHDR") {
      const dv = new DataView(ch.data.buffer, ch.data.byteOffset, ch.data.byteLength);
      width = dv.getUint32(0);
      height = dv.getUint32(4);
      colorType = ch.data[9];
      if (ch.data[8] !== 8) throw new Error("PNG: only 8-bit depth supported");
    } else if (ch.type === "IDAT") idats.push(ch.data);
    at = ch.next;
  }
  const bpp = colorType === 6 ? 4 : colorType === 2 ? 3 : (() => { throw new Error("PNG: need RGB or RGBA"); })();
  const packed = inflateSync(Buffer.concat(idats.map((d) => Buffer.from(d))));
  const stride = width * bpp;
  const rgba = new Uint8ClampedArray(width * height * 4);
  let prev: Uint8Array | null = null;
  let rawAt = 0;
  for (let y = 0; y < height; y++) {
    const filter = packed[rawAt++];
    const row = packed.subarray(rawAt, rawAt + stride);
    rawAt += stride;
    const decoded = unfilterScanline(filter, row, bpp, prev);
    prev = decoded;
    for (let x = 0; x < width; x++) {
      const di = (y * width + x) * 4;
      if (bpp === 4) {
        rgba[di] = decoded[x * 4];
        rgba[di + 1] = decoded[x * 4 + 1];
        rgba[di + 2] = decoded[x * 4 + 2];
        rgba[di + 3] = decoded[x * 4 + 3];
      } else {
        rgba[di] = decoded[x * 3];
        rgba[di + 1] = decoded[x * 3 + 1];
        rgba[di + 2] = decoded[x * 3 + 2];
        rgba[di + 3] = 255;
      }
    }
  }
  return { width, height, data: rgba };
}
