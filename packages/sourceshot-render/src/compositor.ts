import {
  type ColorGrid,
  type GlassPainter,
  type Rgba,
  blendOverOpaque,
  cardBorderRadius,
  cardBorderWidth,
  cardPadding,
  codeLineHeight,
  createBackdropGrid,
  createGlassPainter,
  createGrid,
  editorFontSize,
  editorPadding,
  evalLinearGradient,
  evalRadialGradient,
  gridStep,
  paneInset,
  paneShade,
} from "@sourceshot/core";
import { codeCharAdvanceRatio } from "./fonts.ts";
import {
  type GlyphBitmap,
  type PlacedGlyph,
  getSubpixelPhaseCount,
  glyphCacheKey,
} from "./glyph-atlas.ts";
import { grainTileSize } from "./grain.ts";
import type { Layout } from "./layout-metrics.ts";
import {
  type Shadow9Slice,
  type ThemePaint,
  applyGlassFilter,
  frostBlur,
  frostMargin,
  getShadow9Slice,
  sampleShadow9Slice,
  sdRoundedRect,
} from "./theme-paint.ts";

export type CompositeInput = {
  layout: Layout;
  paint: ThemePaint;
  scale: number;
  grainStrength: number;
  grainPixels?: Uint8Array;
  placedLines: readonly PlacedGlyph[][];
  glyphBitmaps: Map<string, GlyphBitmap | null>;
  /**
   * Yields back to the Node event loop periodically during compositing so concurrent
   * UI animations (such as VS Code's camera flash) stay smooth without stalling.
   */
  yieldToEventLoop?: boolean;
};

export type CompositeResult = {
  /** Pre-filtered 24-bit RGB scanlines (`stride = outWidth * 3 + 1`, filter byte 0). */
  scanlines: Buffer;
  outWidth: number;
  outHeight: number;
};

/** A blurred rounded rectangle, placed relative to the card and tinted. */
type CompiledShadow = {
  slice: Shadow9Slice;
  x: number;
  y: number;
  w: number;
  h: number;
  r: number;
  g: number;
  b: number;
  a: number;
};

/** One scanline of a `ColorGrid`, already interpolated vertically. */
type GridRow = { r: Float32Array; g: Float32Array; b: Float32Array };

/** Everything about a pixel's place in the card that does not depend on the theme's fields. */
type Shade = {
  /** Coverage of the card itself. */
  card: number;
  /** Premultiplied drop shadow and what it leaves of the frame. */
  shadow: Float32Array;
};

type RenderContext = {
  out: Uint8Array;
  stride: number;
  PW: number;
  scale: number;
  invScale: number;
  cardX: number;
  cardY: number;
  cardW: number;
  cardH: number;
  frameGrid: ColorGrid;
  paneGrid: ColorGrid;
  frameRow: GridRow;
  paneRow: GridRow;
  dropShadows: readonly CompiledShadow[];
  glass: GlassPainter;
  shadowTopCss: number;
  shadowBotCss: number;
  hasGrain: boolean;
  grainVal: Float32Array;
  grainAlp: Float32Array;
  /** Rows between these are identical apart from the gradients, so `columnShades` covers them. */
  bandTop: number;
  bandBot: number;
  /** Device-pixel box where only the pane's own gradient is visible. */
  paneLeft: number;
  paneRight: number;
  paneTop: number;
  paneBot: number;
  columnShades: readonly (Shade | undefined)[];
  spanCount: number;
  spanLens: Int32Array;
  spanGx: Int32Array;
  spanT0: Float32Array;
  spanDt: Float32Array;
  frameGx: Int32Array;
  frameTx: Float32Array;
  cardGx: Int32Array;
  cardTx: Float32Array;
  grainX: Int32Array;
  scratch: Shade;
  pixC: Float32Array;
  tmpC: Float32Array;
};

const yieldRowChunk = 512;
const codeBaselineCss = 16.0;
const emptyFloat32 = new Float32Array(0);

function clamp01(value: number): number {
  return value < 0 ? 0 : value > 1 ? 1 : value;
}

/** Strength of the pane's shading at a distance from its edge. */
function evalPaneFalloff(depth: number): number {
  const { falloff } = paneShade;
  for (let i = 1; i < falloff.length; i += 1) {
    const [from, start] = falloff[i - 1];
    const [to, end] = falloff[i];
    if (depth <= to) {
      return start + (end - start) * clamp01((depth - from) / (to - from));
    }
  }
  return 0;
}

function yieldImmediate(): Promise<void> {
  return new Promise((resolve) => {
    setImmediate(resolve);
  });
}

/** Gaussian-blurs a grid whose edges are far enough out for their falloff not to matter. */
function blurGrid({ data, w, h }: ColorGrid, sigma: number): ColorGrid {
  const reach = Math.ceil((sigma * 3) / gridStep);
  const weights = Array.from({ length: reach * 2 + 1 }, (_, i) =>
    Math.exp(-0.5 * (((i - reach) * gridStep) / sigma) ** 2),
  );
  const total = weights.reduce((sum, weight) => sum + weight, 0);

  const pass = (src: Float32Array, count: number, stride: number, lines: number, next: number) => {
    const dst = new Float32Array(src.length);
    for (let line = 0; line < lines; line += 1) {
      for (let i = 0; i < count; i += 1) {
        const to = line * next + i * stride;
        for (let k = -reach; k <= reach; k += 1) {
          const from = line * next + Math.min(count - 1, Math.max(0, i + k)) * stride;
          const weight = weights[k + reach] / total;
          dst[to] += src[from] * weight;
          dst[to + 1] += src[from + 1] * weight;
          dst[to + 2] += src[from + 2] * weight;
        }
      }
    }
    return dst;
  };

  const rows = pass(data, w, 3, h, w * 3);
  return { data: pass(rows, h, w * 3, w, 3), w, h };
}

function createGridRow({ w }: ColorGrid): GridRow {
  return { r: new Float32Array(w), g: new Float32Array(w), b: new Float32Array(w) };
}

function sampleRow1D({ r, g, b }: GridRow, gx: number, tx: number, out: Float32Array): void {
  const invTx = 1 - tx;
  out[0] = r[gx] * invTx + r[gx + 1] * tx;
  out[1] = g[gx] * invTx + g[gx + 1] * tx;
  out[2] = b[gx] * invTx + b[gx + 1] * tx;
}

function blendGridRow(
  { data: grid, w: gW, h: gH }: ColorGrid,
  localY: number,
  { r: rowR, g: rowG, b: rowB }: GridRow,
): void {
  const fy = localY / gridStep;
  let gy = fy | 0;
  if (gy >= gH - 1) {
    gy = gH - 2;
  }
  if (gy < 0) {
    gy = 0;
  }
  const ty = clamp01(fy - gy);
  const invTy = 1 - ty;
  const baseA = gy * gW * 3;
  const baseB = baseA + gW * 3;

  for (let gx = 0; gx < gW; gx += 1) {
    const oA = baseA + gx * 3;
    const oB = baseB + gx * 3;
    rowR[gx] = grid[oA] * invTy + grid[oB] * ty;
    rowG[gx] = grid[oA + 1] * invTy + grid[oB + 1] * ty;
    rowB[gx] = grid[oA + 2] * invTy + grid[oB + 2] * ty;
  }
}

function createShade(): Shade {
  return {
    card: 0,
    shadow: new Float32Array([0, 0, 0, 1]),
  };
}

/** Accumulates a premultiplied layer: [r, g, b, remaining transmission]. */
function addLayer(layer: Float32Array, shadow: Omit<Rgba, "a">, alpha: number): void {
  if (alpha <= 0.0005) {
    return;
  }
  const inv = 1 - alpha;
  layer[0] = shadow.r * alpha + layer[0] * inv;
  layer[1] = shadow.g * alpha + layer[1] * inv;
  layer[2] = shadow.b * alpha + layer[2] * inv;
  layer[3] *= inv;
}

function sampleShadow(s: CompiledShadow, x: number, y: number): number {
  return sampleShadow9Slice(s.slice, x, y, s.x, s.y, s.w, s.h);
}

function computeShade(ctx: RenderContext, x: number, y: number, shade: Shade): void {
  const { cardX, cardY, cardW, cardH, scale } = ctx;
  const { shadow } = shade;
  const hx = cardW * 0.5;
  const hy = cardH * 0.5;
  const sd = sdRoundedRect(x, y, cardX + hx, cardY + hy, hx, hy, cardBorderRadius);

  shade.card = clamp01(0.5 - sd * scale);
  shadow[0] = shadow[1] = shadow[2] = 0;
  shadow[3] = 1;

  if (shade.card < 1) {
    // Shadows stop at the card, which would otherwise darken the glass above them.
    for (const s of ctx.dropShadows) {
      addLayer(shadow, s, sampleShadow(s, x, y) * s.a);
    }
  }
}

function paintShadedPixel(
  ctx: RenderContext,
  shade: Shade,
  px: number,
  cssX: number,
  cssY: number,
  grainRowOff: number,
  dst: number,
): void {
  const { out, pixC, tmpC } = ctx;
  const { card } = shade;

  if (card < 1) {
    sampleRow1D(ctx.frameRow, ctx.frameGx[px], ctx.frameTx[px], pixC);
    if (ctx.hasGrain) {
      const gIdx = grainRowOff + ctx.grainX[px];
      const ga = ctx.grainAlp[gIdx];
      const gv = ctx.grainVal[gIdx] * ga;
      const inv = 1 - ga;
      pixC[0] = gv + pixC[0] * inv;
      pixC[1] = gv + pixC[1] * inv;
      pixC[2] = gv + pixC[2] * inv;
    }
    const { shadow } = shade;
    pixC[0] = shadow[0] + pixC[0] * shadow[3];
    pixC[1] = shadow[1] + pixC[1] * shadow[3];
    pixC[2] = shadow[2] + pixC[2] * shadow[3];
  }

  if (card > 0) {
    if (card === 1) {
      sampleRow1D(ctx.paneRow, ctx.cardGx[px], ctx.cardTx[px], pixC);
    }
    // The rim carries its own coverage and hides everything under it.
    ctx.glass(cssX - ctx.cardX, cssY - ctx.cardY, tmpC);
    const inv = 1 - tmpC[3];
    pixC[0] = tmpC[0] + pixC[0] * inv;
    pixC[1] = tmpC[1] + pixC[1] * inv;
    pixC[2] = tmpC[2] + pixC[2] * inv;
  }

  out[dst] = (pixC[0] + 0.5) | 0;
  out[dst + 1] = (pixC[1] + 0.5) | 0;
  out[dst + 2] = (pixC[2] + 0.5) | 0;
}

function fillInteriorSpans(
  out: Uint8Array,
  startDst: number,
  spanCount: number,
  spanLens: Int32Array,
  spanGx: Int32Array,
  spanT0: Float32Array,
  spanDt: Float32Array,
  { r: rowCardR, g: rowCardG, b: rowCardB }: GridRow,
): void {
  let dst = startDst;
  for (let s = 0; s < spanCount; s += 1) {
    const gx = spanGx[s];
    const rL = rowCardR[gx];
    const rR = rowCardR[gx + 1];
    const gL = rowCardG[gx];
    const gR = rowCardG[gx + 1];
    const bL = rowCardB[gx];
    const bR = rowCardB[gx + 1];
    const t0 = spanT0[s];
    const dt = spanDt[s];
    let r = ((rL + (rR - rL) * t0) * 65536 + 32768) | 0;
    let g = ((gL + (gR - gL) * t0) * 65536 + 32768) | 0;
    let b = ((bL + (bR - bL) * t0) * 65536 + 32768) | 0;
    const dr = ((rR - rL) * dt * 65536) | 0;
    const dg = ((gR - gL) * dt * 65536) | 0;
    const db = ((bR - bL) * dt * 65536) | 0;
    for (let k = spanLens[s]; k > 0; k -= 1) {
      out[dst] = r >> 16;
      out[dst + 1] = g >> 16;
      out[dst + 2] = b >> 16;
      r += dr;
      g += dg;
      b += db;
      dst += 3;
    }
  }
}

/**
 * Synchronous scanline range renderer — kept out of `async` functions so V8 TurboFan
 * optimizes the pixel inner loops cleanly without async-generator context overhead.
 */
function renderScanlineRange(ctx: RenderContext, pyStart: number, pyEnd: number): void {
  const { out, stride, PW, invScale, cardY, cardH, columnShades, scratch } = ctx;
  const { paneLeft, paneRight } = ctx;

  for (let py = pyStart; py < pyEnd; py += 1) {
    const rowOff = py * stride;
    out[rowOff] = 0; // PNG filter = None
    const cssY = (py + 0.5) * invScale;
    const grainRowOff =
      ((((cssY | 0) % grainTileSize) + grainTileSize) % grainTileSize) * grainTileSize;
    const inShadow = cssY >= ctx.shadowTopCss && cssY <= ctx.shadowBotCss;
    const inBand = py >= ctx.bandTop && py < ctx.bandBot;
    const inPane = py >= ctx.paneTop && py < ctx.paneBot && paneRight > paneLeft;

    blendGridRow(ctx.frameGrid, cssY, ctx.frameRow);
    if (cssY >= cardY - 1 && cssY <= cardY + cardH + 1) {
      blendGridRow(ctx.paneGrid, cssY - cardY, ctx.paneRow);
    }
    if (!inShadow) {
      scratch.card = 0;
      scratch.shadow.fill(0);
      scratch.shadow[3] = 1;
    }

    let px = 0;
    while (px < PW) {
      if (inPane && px === paneLeft) {
        fillInteriorSpans(
          out,
          rowOff + 1 + px * 3,
          ctx.spanCount,
          ctx.spanLens,
          ctx.spanGx,
          ctx.spanT0,
          ctx.spanDt,
          ctx.paneRow,
        );
        px = paneRight;
        continue;
      }

      const cssX = (px + 0.5) * invScale;
      let shade = inBand ? columnShades[px] : undefined;
      if (!shade) {
        shade = scratch;
        if (inShadow) {
          computeShade(ctx, cssX, cssY, shade);
        }
      }
      paintShadedPixel(ctx, shade, px, cssX, cssY, grainRowOff, rowOff + 1 + px * 3);
      px += 1;
    }
  }
}

function blitPlacedGlyphs(
  out: Uint8Array,
  stride: number,
  PW: number,
  PH: number,
  innerX: number,
  innerY: number,
  innerW: number,
  innerH: number,
  scale: number,
  placedLines: readonly PlacedGlyph[][],
  glyphBitmaps: Map<string, GlyphBitmap | null>,
): void {
  const phases = getSubpixelPhaseCount(scale);
  const codeLeftCss = innerX + cardPadding + editorPadding;
  const codeTopCss = innerY + cardPadding + editorPadding;
  const lineLeftPx = codeLeftCss * scale;
  const charAdvPx = editorFontSize * codeCharAdvanceRatio * scale;

  const clipLeft = Math.max(0, Math.ceil(innerX * scale));
  const clipRight = Math.min(PW, Math.floor((innerX + innerW) * scale));
  const clipTop = Math.max(0, Math.ceil(innerY * scale));
  const clipBot = Math.min(PH, Math.floor((innerY + innerH) * scale));

  for (let i = 0; i < placedLines.length; i += 1) {
    const items = placedLines[i];
    if (items.length === 0) {
      continue;
    }

    const baseY = Math.round((codeTopCss + i * codeLineHeight + codeBaselineCss) * scale);

    for (let j = 0; j < items.length; j += 1) {
      const item = items[j];
      const xPx = lineLeftPx + item.col * charAdvPx;
      let baseX: number;
      let phase: number;
      if (phases === 2) {
        const shifted = xPx + 0.25;
        baseX = Math.floor(shifted);
        phase = shifted - baseX >= 0.5 ? 1 : 0;
      } else {
        baseX = Math.round(xPx);
        phase = 0;
      }

      const bmp = glyphBitmaps.get(glyphCacheKey(item.styleId, phase, item.text));
      if (!bmp) {
        continue;
      }

      const gx0 = baseX + bmp.offX;
      const gy0 = baseY + bmp.offY;
      const sr = (item.rgb >> 16) & 0xff;
      const sg = (item.rgb >> 8) & 0xff;
      const sb = item.rgb & 0xff;
      const { bw, bh, alpha } = bmp;

      const yStart = gy0 < clipTop ? clipTop - gy0 : 0;
      const yEnd = gy0 + bh > clipBot ? clipBot - gy0 : bh;
      const xStart = gx0 < clipLeft ? clipLeft - gx0 : 0;
      const xEnd = gx0 + bw > clipRight ? clipRight - gx0 : bw;

      for (let by = yStart; by < yEnd; by += 1) {
        const aRow = by * bw;
        const dRow = (gy0 + by) * stride + 1 + gx0 * 3;
        for (let bx = xStart; bx < xEnd; bx += 1) {
          const a = alpha[aRow + bx];
          if (a === 0) {
            continue;
          }
          const p = dRow + bx * 3;
          if (a === 255) {
            out[p] = sr;
            out[p + 1] = sg;
            out[p + 2] = sb;
          } else {
            const inv = 255 - a;
            out[p] = (sr * a + out[p] * inv + 128) >> 8;
            out[p + 1] = (sg * a + out[p + 1] * inv + 128) >> 8;
            out[p + 2] = (sb * a + out[p + 2] * inv + 128) >> 8;
          }
        }
      }
    }
  }
}

/** Maps every device column onto a grid that starts at `originX`. */
function mapColumns(PW: number, invScale: number, originX: number, { w }: ColorGrid) {
  const index = new Int32Array(PW);
  const fraction = new Float32Array(PW);
  for (let px = 0; px < PW; px += 1) {
    const fx = ((px + 0.5) * invScale - originX) / gridStep;
    const gx = Math.max(0, Math.min(w - 2, Math.floor(fx)));
    index[px] = gx;
    fraction[px] = clamp01(fx - gx);
  }
  return { index, fraction };
}

/**
 * Directly renders a SourceShot snapshot (folded backdrop, film grain,
 * real Gaussian drop shadows, a refracting glass rim with lit edges, the frosted pane,
 * and syntax-highlighted code glyphs) into a pre-filtered 24-bit RGB PNG scanline buffer.
 */
export async function compositeSnapshot({
  layout,
  paint,
  scale,
  grainStrength,
  grainPixels,
  placedLines,
  glyphBitmaps,
  yieldToEventLoop = false,
}: CompositeInput): Promise<CompositeResult> {
  const W = layout.width;
  const H = layout.height;
  const PW = Math.max(1, Math.round(W * scale));
  const PH = Math.max(1, Math.round(H * scale));
  const invScale = 1 / scale;

  const stride = PW * 3 + 1;
  const scanlines = Buffer.allocUnsafe(stride * PH);
  const out = new Uint8Array(scanlines.buffer, scanlines.byteOffset, scanlines.byteLength);

  const cardW = layout.cardWidth;
  const cardH = layout.cardHeight;
  const cardX = (W - cardW) * 0.5;
  const cardY = (H - cardH) * 0.5;

  // 1. Pre-evaluate the smooth fields on coarse grids: the frame and the frosted pane.
  const tmpC = new Float32Array(4);
  const frameGrid = createBackdropGrid(paint.backdrop, W, H);
  const glass = createGlassPainter({
    theme: paint.theme,
    width: cardW,
    height: cardH,
    scale,
    backdrop: frameGrid,
    x: cardX,
    y: cardY,
  });

  const frostW = cardW + frostMargin * 2;
  const frostH = cardH + frostMargin * 2;
  const frostGrid = blurGrid(createBackdropGrid(paint.backdrop, frostW, frostH), frostBlur);
  const paneGrid = createGrid(cardW, cardH, (x, y, color) => {
    const gx = (x + frostMargin) / gridStep;
    const gy = (y + frostMargin) / gridStep;
    const offset = (gy * frostGrid.w + gx) * 3;
    color.set(frostGrid.data.subarray(offset, offset + 3));
    applyGlassFilter(color, paint.paneSaturation, paint.paneBrightness);
    evalLinearGradient(paint.pane, x, y, cardW, cardH, tmpC);
    blendOverOpaque(color, tmpC);
    evalRadialGradient(paint.paneSheen, x, y, cardW, cardH, tmpC);
    blendOverOpaque(color, tmpC);
    for (const { side, r, g, b, a } of paint.paneShades) {
      const depth = (side === "top" ? y : cardH - y) - paneInset;
      tmpC.set([r, g, b, a * evalPaneFalloff(depth)]);
      blendOverOpaque(color, tmpC);
    }
  });

  // 2. Compile every drop shadow into a 9-slice of an exact Gaussian-blurred rounded rectangle.
  const dropShadows = paint.shadows.map(({ dx, dy, sigma, ...color }): CompiledShadow => ({
    slice: getShadow9Slice(cardBorderRadius, sigma),
    x: cardX + dx,
    y: cardY + dy,
    w: cardW,
    h: cardH,
    ...color,
  }));
  let shadowTopCss = cardY;
  let shadowBotCss = cardY + cardH;
  for (const s of dropShadows) {
    shadowTopCss = Math.min(shadowTopCss, s.y - s.slice.pad);
    shadowBotCss = Math.max(shadowBotCss, s.y + s.h + s.slice.pad);
  }

  // Past its corners a blurred edge only varies along one axis. Rows clear of every corner
  // share one set of column shades; pixels clear of the inner ones need no shading at all.
  let bandTopCss = cardY + cardBorderRadius;
  let bandBotCss = cardY + cardH - cardBorderRadius;
  let rim = paneInset + 2;
  for (const s of dropShadows) {
    const corner = s.slice.half - s.slice.pad;
    bandTopCss = Math.max(bandTopCss, s.y + corner);
    bandBotCss = Math.min(bandBotCss, s.y + s.h - corner);
  }
  // The clear box has square corners, which sit closer to the rounded outline than its sides.
  if (rim < cardBorderRadius) {
    rim = cardBorderRadius - (cardBorderRadius - rim) * Math.SQRT1_2;
  }

  const toPx = (css: number, limit: number, round: (value: number) => number) =>
    Math.min(limit, Math.max(0, round(css * scale)));
  const paneLeft = toPx(cardX + rim, PW, Math.ceil);
  const paneRight = toPx(cardX + cardW - rim, PW, Math.floor);

  const grainAlphaScale = grainPixels ? paint.grainOpacity * grainStrength : 0;
  const hasGrain = grainAlphaScale > 0 && grainPixels !== undefined;
  let grainVal = emptyFloat32;
  let grainAlp = emptyFloat32;

  if (hasGrain) {
    const count = grainTileSize * grainTileSize;
    grainVal = new Float32Array(count);
    grainAlp = new Float32Array(count);
    for (let i = 0; i < count; i += 1) {
      grainVal[i] = grainPixels[i * 4];
      grainAlp[i] = (grainPixels[i * 4 + 3] / 255) * grainAlphaScale;
    }
  }

  // 3. Flatten the pane's horizontal interpolation into runs that share a grid cell.
  const spanLens: number[] = [];
  const spanGx: number[] = [];
  const spanT0: number[] = [];
  const spanDt: number[] = [];
  for (let px = paneLeft; px < paneRight;) {
    const fx = ((px + 0.5) * invScale - cardX) / gridStep;
    const gx = Math.max(0, Math.min(paneGrid.w - 2, Math.floor(fx)));
    const nextGridCssX = cardX + (gx + 1) * gridStep;
    const pxEnd = Math.max(px + 1, Math.min(paneRight, Math.ceil(nextGridCssX * scale - 0.5)));
    const len = pxEnd - px;
    const t0 = clamp01(fx - gx);
    const t1 = clamp01(((pxEnd - 0.5) * invScale - cardX) / gridStep - gx);
    spanLens.push(len);
    spanGx.push(gx);
    spanT0.push(t0);
    spanDt.push(len > 1 ? (t1 - t0) / (len - 1) : 0);
    px = pxEnd;
  }

  const frameColumns = mapColumns(PW, invScale, 0, frameGrid);
  const cardColumns = mapColumns(PW, invScale, cardX, paneGrid);
  const columnShades: (Shade | undefined)[] = Array.from({ length: PW });

  const ctx: RenderContext = {
    out,
    stride,
    PW,
    scale,
    invScale,
    cardX,
    cardY,
    cardW,
    cardH,
    frameGrid,
    paneGrid,
    frameRow: createGridRow(frameGrid),
    paneRow: createGridRow(paneGrid),
    dropShadows,
    glass,
    shadowTopCss,
    shadowBotCss,
    hasGrain,
    grainVal,
    grainAlp,
    bandTop: toPx(bandTopCss, PH, Math.ceil),
    bandBot: toPx(bandBotCss, PH, Math.floor),
    paneLeft,
    paneRight,
    paneTop: toPx(cardY + rim, PH, Math.ceil),
    paneBot: toPx(cardY + cardH - rim, PH, Math.floor),
    columnShades,
    spanCount: spanLens.length,
    spanLens: Int32Array.from(spanLens),
    spanGx: Int32Array.from(spanGx),
    spanT0: Float32Array.from(spanT0),
    spanDt: Float32Array.from(spanDt),
    frameGx: frameColumns.index,
    frameTx: frameColumns.fraction,
    cardGx: cardColumns.index,
    cardTx: cardColumns.fraction,
    grainX: Int32Array.from(
      { length: PW },
      (_, px) => (((px + 0.5) * invScale) % grainTileSize) | 0,
    ),
    scratch: createShade(),
    pixC: new Float32Array(3),
    tmpC,
  };

  if (ctx.bandBot > ctx.bandTop) {
    const midCssY = (bandTopCss + bandBotCss) * 0.5;
    for (let px = 0; px < PW; px += 1) {
      if (px >= paneLeft && px < paneRight) {
        continue;
      }
      const shade = createShade();
      computeShade(ctx, (px + 0.5) * invScale, midCssY, shade);
      columnShades[px] = shade;
    }
  }

  // 4. Render scanlines synchronously (or in cooperative chunks when yielding for animations).
  if (yieldToEventLoop) {
    for (let py = 0; py < PH; py += yieldRowChunk) {
      if (py > 0) {
        await yieldImmediate();
      }
      renderScanlineRange(ctx, py, Math.min(PH, py + yieldRowChunk));
    }
  } else {
    renderScanlineRange(ctx, 0, PH);
  }

  // 5. Blit code glyphs clipped cleanly to the inner card bounds (`overflow: hidden`).
  blitPlacedGlyphs(
    out,
    stride,
    PW,
    PH,
    cardX + cardBorderWidth,
    cardY + cardBorderWidth,
    Math.max(1, cardW - cardBorderWidth * 2),
    Math.max(1, cardH - cardBorderWidth * 2),
    scale,
    placedLines,
    glyphBitmaps,
  );

  return { scanlines, outWidth: PW, outHeight: PH };
}
