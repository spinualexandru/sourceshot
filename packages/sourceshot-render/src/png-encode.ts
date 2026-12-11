import { promisify } from "node:util";
import zlib from "node:zlib";

const deflateAsync = promisify(zlib.deflate);
const pngSignature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const iendChunk = Buffer.from([
  0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82,
]);

// Feature-detect Node 22.2+'s SIMD C++ zlib.crc32; fall back cleanly on older runtimes.
const nativeCrc32: ((data: Uint8Array, value?: number) => number) | undefined =
  typeof (zlib as { crc32?: unknown }).crc32 === "function"
    ? (zlib as unknown as { crc32: (data: Uint8Array, value?: number) => number }).crc32
    : undefined;

let fallbackCrcTable: Uint32Array | undefined;

function computeCrc32(buf: Uint8Array): number {
  if (nativeCrc32) {
    return nativeCrc32(buf) >>> 0;
  }

  if (!fallbackCrcTable) {
    fallbackCrcTable = new Uint32Array(256);
    for (let n = 0; n < 256; n += 1) {
      let c = n;
      for (let k = 0; k < 8; k += 1) {
        c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      }
      fallbackCrcTable[n] = c >>> 0;
    }
  }

  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    crc = fallbackCrcTable[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function makeChunk(type: string, data: Buffer): Buffer {
  const chunk = Buffer.allocUnsafe(12 + data.length);
  chunk.writeUInt32BE(data.length, 0);
  chunk.write(type, 4, 4, "ascii");
  data.copy(chunk, 8);
  chunk.writeUInt32BE(computeCrc32(chunk.subarray(4, 8 + data.length)), 8 + data.length);
  return chunk;
}

function buildIhdr(width: number, height: number): Buffer {
  const ihdr = Buffer.allocUnsafe(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // 8-bit depth
  ihdr[9] = 2; // Color type 2: opaque 24-bit RGB
  ihdr[10] = 0; // Deflate compression
  ihdr[11] = 0; // Adaptive filtering
  ihdr[12] = 0; // No interlace
  return makeChunk("IHDR", ihdr);
}

/**
 * Encodes a pre-filtered 24-bit RGB scanline buffer (each row prefixed with a 1-byte
 * PNG filter byte, total length `(width * 3 + 1) * height`) into a valid PNG buffer.
 *
 * Uses Node's async `zlib.deflate` so compression runs on libuv's C++ threadpool without
 * blocking the JS event loop (keeping VS Code's shutter flash smooth).
 */
export async function encodeRgbScanlinesToPng(
  scanlines: Buffer,
  width: number,
  height: number,
  level = 2,
): Promise<Buffer> {
  const idatPayload = await deflateAsync(scanlines, { level });
  const ihdrChunk = buildIhdr(width, height);
  const idatChunk = makeChunk("IDAT", idatPayload);
  return Buffer.concat([pngSignature, ihdrChunk, idatChunk, iendChunk]);
}
