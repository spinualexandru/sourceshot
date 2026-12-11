import { inflateSync } from "node:zlib";
import { describe, expect, it } from "vite-plus/test";
import { encodeRgbScanlinesToPng } from "./png-encode.ts";

describe("encodeRgbScanlinesToPng", () => {
  it("encodes valid 24-bit RGB PNG chunks that round-trip scanline bytes", async () => {
    const width = 4;
    const height = 3;
    const stride = width * 3 + 1;
    const scanlines = Buffer.alloc(stride * height);

    for (let y = 0; y < height; y += 1) {
      const rowOff = y * stride;
      scanlines[rowOff] = 0; // None filter
      for (let x = 0; x < width; x += 1) {
        const px = rowOff + 1 + x * 3;
        scanlines[px] = x * 50;
        scanlines[px + 1] = y * 80;
        scanlines[px + 2] = 200;
      }
    }

    const png = await encodeRgbScanlinesToPng(scanlines, width, height);

    // 8-byte PNG signature
    expect(png.subarray(0, 8)).toEqual(
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    );

    // IHDR chunk at offset 8
    expect(png.readUInt32BE(8)).toBe(13);
    expect(png.toString("ascii", 12, 16)).toBe("IHDR");
    expect(png.readUInt32BE(16)).toBe(width);
    expect(png.readUInt32BE(20)).toBe(height);
    expect(png[24]).toBe(8); // bit depth
    expect(png[25]).toBe(2); // RGB color type

    // IDAT chunk starts at offset 33
    const idatLen = png.readUInt32BE(33);
    expect(png.toString("ascii", 37, 41)).toBe("IDAT");
    const inflated = inflateSync(png.subarray(41, 41 + idatLen));
    expect(inflated).toEqual(scanlines);

    // IEND chunk at the end
    const iendOff = 41 + idatLen + 4;
    expect(png.readUInt32BE(iendOff)).toBe(0);
    expect(png.toString("ascii", iendOff + 4, iendOff + 8)).toBe("IEND");
  });
});
