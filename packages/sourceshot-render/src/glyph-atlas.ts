import { codeLineHeight, editorFontSize } from "@sourceshot/core";
import { type CodeLine, charWidth } from "./code-lines.ts";
import { parseColor } from "./color.ts";
import { type FontStyleId, codeCharAdvanceRatio, codeFontFamily } from "./fonts.ts";
import type { RawSvgRasterizer } from "./grain.ts";

export type GlyphBitmap = {
  bw: number;
  bh: number;
  offX: number;
  offY: number;
  alpha: Uint8Array;
};

export type PlacedGlyph = {
  col: number;
  styleId: FontStyleId;
  text: string;
  cols: number;
  rgb: number;
};

export type PreparedCodeLines = {
  lines: PlacedGlyph[][];
  uniqueEntries: Map<string, GlyphRequest>;
};

export type GlyphRequest = {
  key: string;
  styleId: FontStyleId;
  text: string;
  cols: number;
  phase: number;
};

/**
 * Characters that participate in JetBrains Mono programming ligatures (`calt`).
 * Delimiters like `() {} [] , " '` are deliberately excluded so combinations like
 * `");` or `({` do not create combinatorial unique atlas entries.
 */
const ligatureCharCodes = new Set(
  Array.from("-=><!&|:./*+?~#$@^_%\\;`").map((ch) => ch.charCodeAt(0)),
);

const maxLigatureRunLength = 4;

function isValidXml10CodePoint(cp: number): boolean {
  return (
    cp === 0x09 ||
    cp === 0x0a ||
    cp === 0x0d ||
    (cp >= 0x20 && cp <= 0xd7ff) ||
    (cp >= 0xe000 && cp <= 0xfffd) ||
    (cp >= 0x10000 && cp <= 0x10ffff)
  );
}

function escapeXml(value: string): string {
  return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}

export function getSubpixelPhaseCount(scale: number): 1 | 2 {
  return scale < 1.5 ? 2 : 1;
}

export function glyphCacheKey(styleId: FontStyleId, phase: number, text: string): string {
  return `${styleId}:${phase}:${text}`;
}

/**
 * Splits highlighted code lines into positioned glyph/ligature placements and collects
 * the exact set of unique `(styleId, phase, text)` entries needed for the atlas.
 */
export function prepareCodeLines(
  lines: readonly CodeLine[],
  codeLeftCss: number,
  scale: number,
): PreparedCodeLines {
  const phases = getSubpixelPhaseCount(scale);
  const charAdvPx = editorFontSize * codeCharAdvanceRatio * scale;
  const lineLeftPx = codeLeftCss * scale;
  const uniqueEntries = new Map<string, GlyphRequest>();
  const colorCache = new Map<string, number>();
  const placedLines: PlacedGlyph[][] = [];

  const toPackedRgb = (color: string): number => {
    const cached = colorCache.get(color);
    if (cached !== undefined) {
      return cached;
    }
    const parsed = parseColor(color);
    const packed =
      ((Math.round(parsed.r) & 0xff) << 16) |
      ((Math.round(parsed.g) & 0xff) << 8) |
      (Math.round(parsed.b) & 0xff);
    colorCache.set(color, packed);
    return packed;
  };

  const registerPlacement = (
    items: PlacedGlyph[],
    col: number,
    styleId: FontStyleId,
    text: string,
    cols: number,
    rgb: number,
  ) => {
    let phase = 0;
    if (phases === 2) {
      const xPx = lineLeftPx + col * charAdvPx;
      const shifted = xPx + 0.25;
      phase = shifted - Math.floor(shifted) >= 0.5 ? 1 : 0;
    }

    const key = glyphCacheKey(styleId, phase, text);
    if (!uniqueEntries.has(key)) {
      uniqueEntries.set(key, { key, styleId, text, cols, phase });
    }
    items.push({ col, styleId, text, cols, rgb });
  };

  for (const line of lines) {
    const items: PlacedGlyph[] = [];
    let col = 0;

    for (const span of line.spans) {
      const styleId = ((span.bold ? 1 : 0) | (span.italic ? 2 : 0)) as FontStyleId;
      const rgb = toPackedRgb(span.color);
      const text = span.text;
      let i = 0;

      while (i < text.length) {
        const codeUnit = text.charCodeAt(i);
        if (codeUnit === 0x20) {
          let end = i + 1;
          while (end < text.length && text.charCodeAt(end) === 0x20) {
            end += 1;
          }
          col += end - i;
          i = end;
          continue;
        }

        if (ligatureCharCodes.has(codeUnit)) {
          let end = i + 1;
          while (
            end < text.length &&
            end - i < maxLigatureRunLength &&
            ligatureCharCodes.has(text.charCodeAt(end))
          ) {
            end += 1;
          }
          const cols = end - i;
          registerPlacement(items, col, styleId, text.slice(i, end), cols, rgb);
          col += cols;
          i = end;
          continue;
        }

        const cp = text.codePointAt(i) ?? 0;
        const step = cp > 0xffff ? 2 : 1;
        const cols = charWidth(cp);
        if (isValidXml10CodePoint(cp)) {
          registerPlacement(items, col, styleId, text.slice(i, i + step), cols, rgb);
        }
        col += cols;
        i += step;
      }
    }

    placedLines.push(items);
  }

  return { lines: placedLines, uniqueEntries };
}

// Keep bounded per-scale glyph caches so repeated VS Code captures spend ~0 ms on glyphs.
const maxCachedScales = 6;
const maxCachedGlyphsPerScale = 4096;
const atlasCaches = new Map<string, Map<string, GlyphBitmap | null>>();

function getScaleCache(cacheKey: string): Map<string, GlyphBitmap | null> {
  let cache = atlasCaches.get(cacheKey);
  if (cache) {
    // Refresh LRU order.
    atlasCaches.delete(cacheKey);
    atlasCaches.set(cacheKey, cache);
    return cache;
  }

  if (atlasCaches.size >= maxCachedScales) {
    const oldestKey = atlasCaches.keys().next().value;
    if (oldestKey !== undefined) {
      atlasCaches.delete(oldestKey);
    }
  }

  cache = new Map();
  atlasCaches.set(cacheKey, cache);
  return cache;
}

const styleSvgAttrs: readonly [string, string, string, string] = [
  "",
  ' font-weight="700"',
  ' font-style="italic"',
  ' font-weight="700" font-style="italic"',
];

type AtlasSlot = {
  entry: GlyphRequest;
  slotPx: number;
  xCss: number;
};

type AtlasRow = {
  styleId: FontStyleId;
  yCss: number;
  slots: AtlasSlot[];
};

/**
 * Ensures every unique glyph/ligature in `uniqueEntries` is rasterized at `scale`
 * into a tight anti-aliased alpha bitmap, caching results across renders.
 *
 * Uses one `<text>` element per used font style row with explicit `<tspan x="...">`
 * placement so missing glyphs, wide CJK characters, or emoji can never shift neighbors.
 */
export async function ensureGlyphAtlas(
  uniqueEntries: Map<string, GlyphRequest>,
  scale: number,
  rasterizeRawSvg: RawSvgRasterizer,
  cacheNamespace = "default",
): Promise<Map<string, GlyphBitmap | null>> {
  const scaleKey = `${cacheNamespace}:${Math.round(scale * 1000)}`;
  const cache = getScaleCache(scaleKey);

  const missing: GlyphRequest[] = [];
  for (const entry of uniqueEntries.values()) {
    if (!cache.has(entry.key)) {
      missing.push(entry);
    }
  }

  if (missing.length === 0) {
    return cache;
  }

  const phases = getSubpixelPhaseCount(scale);
  const charAdv = editorFontSize * codeCharAdvanceRatio;
  const cellH = Math.ceil(codeLineHeight + 8);
  const baselineOffset = 21;
  const maxRowPx = Math.max(2048, Math.ceil(2400 * scale));
  const padPx = Math.max(4, Math.ceil(charAdv * scale));

  const groups: [GlyphRequest[], GlyphRequest[], GlyphRequest[], GlyphRequest[]] = [[], [], [], []];
  for (const entry of missing) {
    groups[entry.styleId].push(entry);
  }

  const rows: AtlasRow[] = [];
  const usedStyleIds: FontStyleId[] = [];
  let maxUsedPx = padPx * 2;
  let curYCss = 0;

  for (let s = 0; s < 4; s += 1) {
    const styleId = s as FontStyleId;
    const entries = groups[styleId];
    if (entries.length === 0) {
      continue;
    }

    usedStyleIds.push(styleId);
    let curSlotPx = padPx;
    let slots: AtlasSlot[] = [];

    for (const entry of entries) {
      const slotSpanPx = Math.ceil((entry.cols + 2) * charAdv * scale) + 2;
      if (slots.length > 0 && curSlotPx + slotSpanPx + padPx > maxRowPx) {
        if (curSlotPx + padPx > maxUsedPx) {
          maxUsedPx = curSlotPx + padPx;
        }
        rows.push({ styleId, yCss: curYCss, slots });
        curYCss += cellH;
        curSlotPx = padPx;
        slots = [];
      }

      const subOffset = entry.phase / phases;
      const xCss = (curSlotPx + subOffset) / scale;
      slots.push({ entry, slotPx: curSlotPx, xCss });
      curSlotPx += slotSpanPx;
    }

    if (slots.length > 0) {
      if (curSlotPx + padPx > maxUsedPx) {
        maxUsedPx = curSlotPx + padPx;
      }
      rows.push({ styleId, yCss: curYCss, slots });
      curYCss += cellH;
    }
  }

  const atlasWCss = Math.max(32, Math.ceil(maxUsedPx / scale));
  const atlasHCss = Math.max(cellH, curYCss);

  const textTags: string[] = [];
  for (const row of rows) {
    const tspans: string[] = [];
    for (const slot of row.slots) {
      tspans.push(`<tspan x="${slot.xCss.toFixed(3)}">${escapeXml(slot.entry.text)}</tspan>`);
    }
    textTags.push(
      `<text y="${row.yCss + baselineOffset}"${styleSvgAttrs[row.styleId]} xml:space="preserve">${tspans.join("")}</text>`,
    );
  }

  const atlasSvg = `<svg width="${atlasWCss}" height="${atlasHCss}" viewBox="0 0 ${atlasWCss} ${atlasHCss}" xmlns="http://www.w3.org/2000/svg"><g font-family="${codeFontFamily}" font-size="${editorFontSize}" fill="#ffffff">${textTags.join("")}</g></svg>`;

  const {
    pixels,
    width: pw,
    height: ph,
  } = await rasterizeRawSvg(atlasSvg, {
    zoom: scale,
    fontStyleIds: usedStyleIds,
  });

  const actualScaleX = pw / atlasWCss;
  const actualScaleY = ph / atlasHCss;

  for (const row of rows) {
    const rowTopPx = Math.max(0, Math.floor(row.yCss * actualScaleY));
    const rowBotPx = Math.min(ph, Math.ceil((row.yCss + cellH) * actualScaleY));
    const originY = Math.round((row.yCss + baselineOffset) * actualScaleY);

    for (const slot of row.slots) {
      const originPx = slot.xCss * actualScaleX;
      // Search window allows generous overhang for italic glyphs (`f`, `j`, `y`, `_`).
      const x0 = Math.max(0, Math.floor(originPx - charAdv * 0.65 * actualScaleX));
      const x1 = Math.min(
        pw,
        Math.ceil(originPx + (slot.entry.cols + 0.75) * charAdv * actualScaleX),
      );

      let minX = x1;
      let maxX = x0 - 1;
      let minY = rowBotPx;
      let maxY = rowTopPx - 1;

      for (let y = rowTopPx; y < rowBotPx; y += 1) {
        const rowOff = y * pw * 4;
        for (let x = x0; x < x1; x += 1) {
          if (pixels[rowOff + x * 4 + 3] > 0) {
            if (x < minX) minX = x;
            if (x > maxX) maxX = x;
            if (y < minY) minY = y;
            if (y > maxY) maxY = y;
          }
        }
      }

      if (cache.size >= maxCachedGlyphsPerScale) {
        cache.clear();
      }

      if (maxX >= minX && maxY >= minY) {
        const bw = maxX - minX + 1;
        const bh = maxY - minY + 1;
        const alpha = new Uint8Array(bw * bh);
        for (let y = 0; y < bh; y += 1) {
          const srcRow = (minY + y) * pw * 4 + minX * 4 + 3;
          const dstRow = y * bw;
          for (let x = 0; x < bw; x += 1) {
            alpha[dstRow + x] = pixels[srcRow + x * 4];
          }
        }
        cache.set(slot.entry.key, {
          bw,
          bh,
          offX: minX - slot.slotPx,
          offY: minY - originY,
          alpha,
        });
      } else {
        cache.set(slot.entry.key, null);
      }
    }
  }

  return cache;
}
