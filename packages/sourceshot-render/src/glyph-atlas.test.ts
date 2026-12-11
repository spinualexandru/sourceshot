import { describe, expect, it } from "vite-plus/test";
import { ensureGlyphAtlas, getSubpixelPhaseCount, prepareCodeLines } from "./glyph-atlas.ts";
import type { RawSvgRasterizer } from "./grain.ts";

describe("glyph-atlas", () => {
  it("groups programming ligature operators while keeping delimiters separate", () => {
    const prepared = prepareCodeLines(
      [
        {
          columns: 20,
          spans: [{ text: 'fn(a !== b => "ok");', color: "#ffffff", bold: false, italic: false }],
        },
      ],
      100,
      2,
    );

    const texts = prepared.lines[0].map((item) => item.text);
    expect(texts).toContain("!==");
    expect(texts).toContain("=>");
    expect(texts).toContain("(");
    expect(texts).toContain('"');
    expect(texts).toContain(")");
    expect(texts).not.toContain('");');
  });

  it("strips XML 1.0 illegal control characters and advances wide CJK columns by 2", () => {
    const prepared = prepareCodeLines(
      [
        {
          columns: 10,
          spans: [{ text: "a\x00\x07日本b", color: "#ffffff", bold: false, italic: false }],
        },
      ],
      100,
      2,
    );

    const items = prepared.lines[0];
    expect(items.map((item) => item.text)).toEqual(["a", "日", "本", "b"]);
    expect(items[0].col).toBe(0);
    expect(items[1].col).toBe(1); // 1 for 'a'; stripped control chars are zero-width, as in layout
    expect(items[2].col).toBe(3); // +2 for wide '日'
    expect(items[3].col).toBe(5); // +2 for wide '本'
  });

  it("uses 2 subpixel phases below 1.5x scale and 1 phase at or above 1.5x", () => {
    expect(getSubpixelPhaseCount(1)).toBe(2);
    expect(getSubpixelPhaseCount(1.25)).toBe(2);
    expect(getSubpixelPhaseCount(1.5)).toBe(1);
    expect(getSubpixelPhaseCount(2)).toBe(1);
  });

  it("caches rasterized glyphs across calls and requests only used font styles", async () => {
    const calls: Array<{ svg: string; fontStyleIds?: readonly number[] }> = [];
    const mockRasterizer: RawSvgRasterizer = (svg, options) => {
      calls.push({ svg, fontStyleIds: options?.fontStyleIds });
      const wMatch = /width="(\d+)"/.exec(svg);
      const hMatch = /height="(\d+)"/.exec(svg);
      const width = Number(wMatch?.[1] ?? 64);
      const height = Number(hMatch?.[1] ?? 32);
      const pixels = new Uint8Array(width * height * 4);
      pixels.fill(255);
      return { pixels, width, height };
    };

    const prepared = prepareCodeLines(
      [
        {
          columns: 5,
          spans: [
            { text: "ab", color: "#ffffff", bold: false, italic: false },
            { text: "cd", color: "#ffffff", bold: true, italic: false },
          ],
        },
      ],
      100,
      2,
    );

    const cacheKey = `unit-test-${Date.now()}`;
    await ensureGlyphAtlas(prepared.uniqueEntries, 2, mockRasterizer, cacheKey);
    expect(calls).toHaveLength(1);
    expect(calls[0].fontStyleIds).toEqual([0, 1]);

    // Second call with the same glyphs hits the cache completely.
    await ensureGlyphAtlas(prepared.uniqueEntries, 2, mockRasterizer, cacheKey);
    expect(calls).toHaveLength(1);
  });
});
