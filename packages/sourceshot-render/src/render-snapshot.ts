import {
  type AppTheme,
  type CodeLanguage,
  cardBorderWidth,
  cardPadding,
  editorPadding,
  getSnapshotPixelRatio,
  renderCodeTokens,
} from "@sourceshot/core";
import { clipLines, maxColumns, toCodeLines, trimTrailingBlankLines } from "./code-lines.ts";
import { compositeSnapshot } from "./compositor.ts";
import { ensureGlyphAtlas, prepareCodeLines } from "./glyph-atlas.ts";
import {
  type RawSvgRasterizer,
  type SvgRasterizer,
  defaultGrainStrength,
  getGrainTile,
  getGrainTilePixels,
} from "./grain.ts";
import { computeLayout } from "./layout-metrics.ts";
import { encodeRgbScanlinesToPng } from "./png-encode.ts";
import { buildSnapshotSvg } from "./snapshot-svg.ts";
import { resolveThemePaint } from "./theme-paint.ts";

export type RenderOptions = {
  code: string;
  language: CodeLanguage;
  theme: AppTheme;
  viewport?: number;
  maxCardWidth?: number;
  grainStrength?: number;
  scale?: number;
  /** Optional pixel area ceiling for automatic pixel ratio (ignored when `scale` is explicit). */
  maxPixelArea?: number;
  /** Retained for backwards compatibility; the direct compositor always renders fast real Gaussian shadows. */
  fastShadows?: boolean;
  /** Periodically yields to the event loop during compositing so UI animations stay smooth. */
  yieldToEventLoop?: boolean;
  /** Optional cache namespace isolating glyph atlases across different rasterizers. */
  atlasCacheKey?: string;
  fontsDir?: string;
  /** Fast raw-RGBA SVG rasterizer used for tiny glyph atlases and the 90×90 grain tile. */
  rasterizeRawSvg?: RawSvgRasterizer;
  /** Full-page SVG-to-PNG rasterizer fallback when `rasterizeRawSvg` is omitted. */
  rasterizeSvg?: SvgRasterizer;
};

export type RenderSvgResult = {
  svg: string;
  width: number;
  height: number;
  pixelRatio: number;
};

export type RenderResult = { png: Buffer; svg: string; width: number; height: number };

function resolvePixelRatio(
  width: number,
  height: number,
  scale: number | undefined,
  maxPixelArea: number | undefined,
): number {
  const autoRatio = getSnapshotPixelRatio(width, height);
  const cappedAutoRatio =
    maxPixelArea === undefined
      ? autoRatio
      : Math.max(1, Math.min(autoRatio, Math.sqrt(maxPixelArea / (width * height))));
  return scale ?? cappedAutoRatio;
}

export async function renderSnapshotSvg({
  code,
  language,
  theme,
  viewport,
  maxCardWidth,
  grainStrength = defaultGrainStrength,
  scale,
  maxPixelArea,
  rasterizeSvg,
}: RenderOptions): Promise<RenderSvgResult> {
  const paint = resolveThemePaint(theme);
  const [{ tokens }, grainTileUri] = await Promise.all([
    renderCodeTokens(code, language, theme),
    grainStrength > 0 && rasterizeSvg ? getGrainTile(rasterizeSvg) : Promise.resolve(undefined),
  ]);
  const lines = trimTrailingBlankLines(toCodeLines(tokens, paint.codeForeground));
  const layout = computeLayout({
    columns: maxColumns(lines),
    lines: lines.length,
    viewport,
    maxCardWidth,
  });
  const clippedLines = clipLines(lines, layout.visibleColumns);

  const svg = buildSnapshotSvg({
    lines: clippedLines,
    layout,
    paint,
    grainStrength,
    grainTileUri,
  });
  const pixelRatio = resolvePixelRatio(layout.width, layout.height, scale, maxPixelArea);

  return { svg, width: layout.width, height: layout.height, pixelRatio };
}

export async function renderSnapshot(options: RenderOptions): Promise<RenderResult> {
  const {
    code,
    language,
    theme,
    viewport,
    maxCardWidth,
    grainStrength = defaultGrainStrength,
    scale,
    maxPixelArea,
    yieldToEventLoop = false,
    atlasCacheKey = "default",
    rasterizeRawSvg,
    rasterizeSvg,
  } = options;

  if (!rasterizeRawSvg) {
    if (!rasterizeSvg) {
      throw new Error("renderSnapshot requires either `rasterizeRawSvg` or `rasterizeSvg`.");
    }
    const { svg, width, height, pixelRatio } = await renderSnapshotSvg(options);
    const pngBytes = await rasterizeSvg(svg, pixelRatio);
    const png = Buffer.isBuffer(pngBytes) ? pngBytes : Buffer.from(pngBytes);
    return { png, svg, width, height };
  }

  const paint = resolveThemePaint(theme);
  const [{ tokens }, grainPixels] = await Promise.all([
    renderCodeTokens(code, language, theme),
    grainStrength > 0 ? getGrainTilePixels(rasterizeRawSvg) : Promise.resolve(undefined),
  ]);

  const lines = trimTrailingBlankLines(toCodeLines(tokens, paint.codeForeground));
  const layout = computeLayout({
    columns: maxColumns(lines),
    lines: lines.length,
    viewport,
    maxCardWidth,
  });
  const clippedLines = clipLines(lines, layout.visibleColumns);
  const pixelRatio = resolvePixelRatio(layout.width, layout.height, scale, maxPixelArea);

  const cardX = (layout.width - layout.cardWidth) * 0.5;
  const codeLeftCss = cardX + cardBorderWidth + cardPadding + editorPadding;
  const prepared = prepareCodeLines(clippedLines, codeLeftCss, pixelRatio);
  const glyphBitmaps = await ensureGlyphAtlas(
    prepared.uniqueEntries,
    pixelRatio,
    rasterizeRawSvg,
    atlasCacheKey,
  );

  const { scanlines, outWidth, outHeight } = await compositeSnapshot({
    layout,
    paint,
    scale: pixelRatio,
    grainStrength,
    grainPixels,
    placedLines: prepared.lines,
    glyphBitmaps,
    yieldToEventLoop,
  });

  // Start async libuv PNG deflation first so SVG string assembly overlaps with C++ compression.
  const pngPromise = encodeRgbScanlinesToPng(scanlines, outWidth, outHeight);
  const svg = buildSnapshotSvg({
    lines: clippedLines,
    layout,
    paint,
    grainStrength,
  });
  const png = await pngPromise;

  return { png, svg, width: layout.width, height: layout.height };
}
