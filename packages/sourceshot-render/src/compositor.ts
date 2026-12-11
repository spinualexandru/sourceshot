import {
  cardBorderRadius,
  cardBorderWidth,
  cardPadding,
  codeLineHeight,
  editorFontSize,
  editorPadding,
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
  type ShadowSpec,
  type ThemePaint,
  evalLinearGradient,
  evalRadialGlow,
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

type CompiledShadow = ShadowSpec & { slice: Shadow9Slice };

type MarginProfile = {
  pxStart: number;
  count: number;
  covOuter: Float32Array;
  covInner: Float32Array;
  hairA: Float32Array;
  shadowR: Float32Array;
  shadowG: Float32Array;
  shadowB: Float32Array;
  shadowInv: Float32Array;
  insetR: Float32Array;
  insetG: Float32Array;
  insetB: Float32Array;
  insetInv: Float32Array;
  frameGx: Int32Array;
  frameTx: Float32Array;
  cardGx: Int32Array;
  cardTx: Float32Array;
  grainX: Int32Array;
};

type RenderContext = {
  out: Uint8Array;
  stride: number;
  PW: number;
  PH: number;
  scale: number;
  invScale: number;
  cardX: number;
  cardY: number;
  cardW: number;
  cardH: number;
  cardCx: number;
  cardCy: number;
  cardHx: number;
  cardHy: number;
  innerX: number;
  innerY: number;
  innerW: number;
  innerH: number;
  innerR: number;
  innerHx: number;
  innerHy: number;
  gw: number;
  gh: number;
  frameGrid: Float32Array;
  cgw: number;
  cgh: number;
  cardGrid: Float32Array;
  compiledShadows: readonly CompiledShadow[];
  shadowRegionTopCss: number;
  shadowRegionBotCss: number;
  hasGrain: boolean;
  grainVal: Float32Array;
  grainAlp: Float32Array;
  hasFastBand: boolean;
  fastInteriorTop: number;
  fastInteriorBot: number;
  fastInteriorLeft: number;
  straightInnerLeftPx: number;
  straightInnerRightPx: number;
  leftProf: MarginProfile | undefined;
  rightProf: MarginProfile | undefined;
  spanCount: number;
  spanLens: Int32Array;
  spanGx: Int32Array;
  spanT0: Float32Array;
  spanDt: Float32Array;
  rowFrameR: Float32Array;
  rowFrameG: Float32Array;
  rowFrameB: Float32Array;
  rowCardR: Float32Array;
  rowCardG: Float32Array;
  rowCardB: Float32Array;
  fullFrameGx: Int32Array;
  fullFrameTx: Float32Array;
  fullCardGx: Int32Array;
  fullCardTx: Float32Array;
  fullGrainX: Int32Array;
  paint: ThemePaint;
  borderC: Float32Array;
  pixC: Float32Array;
  cardC: Float32Array;
};

const gradientGridStep = 16;
const yieldRowChunk = 512;
const codeBaselineCss = 16.0;
const emptyFloat32 = new Float32Array(0);

function clamp01(value: number): number {
  return value < 0 ? 0 : value > 1 ? 1 : value;
}

function yieldImmediate(): Promise<void> {
  return new Promise((resolve) => {
    setImmediate(resolve);
  });
}

function blendOverOpaque(dst: Float32Array, src: Float32Array): void {
  const a = src[3];
  if (a <= 0) {
    return;
  }
  const inv = 1 - a;
  dst[0] = src[0] * a + dst[0] * inv;
  dst[1] = src[1] * a + dst[1] * inv;
  dst[2] = src[2] * a + dst[2] * inv;
}

function blendOverAlpha(dst: Float32Array, src: Float32Array): void {
  const sa = src[3];
  if (sa <= 0) {
    return;
  }
  const da = dst[3];
  const outA = sa + da * (1 - sa);
  if (outA <= 1e-6) {
    return;
  }
  const inv = da * (1 - sa);
  dst[0] = (src[0] * sa + dst[0] * inv) / outA;
  dst[1] = (src[1] * sa + dst[1] * inv) / outA;
  dst[2] = (src[2] * sa + dst[2] * inv) / outA;
  dst[3] = outA;
}

function sampleRow1D(
  rowR: Float32Array,
  rowG: Float32Array,
  rowB: Float32Array,
  gx: number,
  tx: number,
  out: Float32Array,
): void {
  const invTx = 1 - tx;
  out[0] = rowR[gx] * invTx + rowR[gx + 1] * tx;
  out[1] = rowG[gx] * invTx + rowG[gx + 1] * tx;
  out[2] = rowB[gx] * invTx + rowB[gx + 1] * tx;
}

function blendGridRow(
  grid: Float32Array,
  gW: number,
  gH: number,
  localY: number,
  rowR: Float32Array,
  rowG: Float32Array,
  rowB: Float32Array,
): void {
  const fy = localY / gradientGridStep;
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

function renderMarginBand(
  ctx: RenderContext,
  prof: MarginProfile,
  cssY: number,
  rowOff: number,
  grainRowOff: number,
): void {
  const {
    out,
    invScale,
    cardX,
    cardY,
    cardW,
    cardH,
    hasGrain,
    grainVal,
    grainAlp,
    rowFrameR,
    rowFrameG,
    rowFrameB,
    rowCardR,
    rowCardG,
    rowCardB,
    paint,
    borderC,
    pixC,
    cardC,
  } = ctx;
  const {
    pxStart,
    count,
    covOuter,
    covInner,
    hairA,
    shadowR,
    shadowG,
    shadowB,
    shadowInv,
    insetR,
    insetG,
    insetB,
    insetInv,
    frameGx,
    frameTx,
    cardGx,
    cardTx,
    grainX,
  } = prof;
  const hairR = paint.cardHairline.r;
  const hairG = paint.cardHairline.g;
  const hairB = paint.cardHairline.b;

  let dst = rowOff + 1 + pxStart * 3;
  for (let i = 0; i < count; i += 1, dst += 3) {
    const ci = covInner[i];
    if (ci >= 1) {
      sampleRow1D(rowCardR, rowCardG, rowCardB, cardGx[i], cardTx[i], cardC);
      const ha = hairA[i];
      if (ha > 0) {
        const inv = 1 - ha;
        cardC[0] = hairR * ha + cardC[0] * inv;
        cardC[1] = hairG * ha + cardC[1] * inv;
        cardC[2] = hairB * ha + cardC[2] * inv;
      }
      out[dst] = (cardC[0] + 0.5) | 0;
      out[dst + 1] = (cardC[1] + 0.5) | 0;
      out[dst + 2] = (cardC[2] + 0.5) | 0;
      continue;
    }

    sampleRow1D(rowFrameR, rowFrameG, rowFrameB, frameGx[i], frameTx[i], pixC);
    if (hasGrain) {
      const gIdx = grainRowOff + grainX[i];
      const ga = grainAlp[gIdx];
      if (ga > 0) {
        const gv = grainVal[gIdx];
        const inv = 1 - ga;
        pixC[0] = gv * ga + pixC[0] * inv;
        pixC[1] = gv * ga + pixC[1] * inv;
        pixC[2] = gv * ga + pixC[2] * inv;
      }
    }

    const sinv = shadowInv[i];
    if (sinv < 1) {
      pixC[0] = shadowR[i] + pixC[0] * sinv;
      pixC[1] = shadowG[i] + pixC[1] * sinv;
      pixC[2] = shadowB[i] + pixC[2] * sinv;
    }

    const co = covOuter[i];
    if (co > 0) {
      const cssX = (pxStart + i + 0.5) * invScale;
      evalLinearGradient(paint.cardBorder, cssX - cardX, cssY - cardY, cardW, cardH, borderC);
      const ba = borderC[3] * co;
      if (ba > 0) {
        const inv = 1 - ba;
        pixC[0] = borderC[0] * ba + pixC[0] * inv;
        pixC[1] = borderC[1] * ba + pixC[1] * inv;
        pixC[2] = borderC[2] * ba + pixC[2] * inv;
      }
      const iinv = insetInv[i];
      if (iinv < 1) {
        pixC[0] = insetR[i] + pixC[0] * iinv;
        pixC[1] = insetG[i] + pixC[1] * iinv;
        pixC[2] = insetB[i] + pixC[2] * iinv;
      }
      if (ci > 0) {
        sampleRow1D(rowCardR, rowCardG, rowCardB, cardGx[i], cardTx[i], cardC);
        const ha = hairA[i];
        if (ha > 0) {
          const inv = 1 - ha;
          cardC[0] = hairR * ha + cardC[0] * inv;
          cardC[1] = hairG * ha + cardC[1] * inv;
          cardC[2] = hairB * ha + cardC[2] * inv;
        }
        const inv = 1 - ci;
        pixC[0] = cardC[0] * ci + pixC[0] * inv;
        pixC[1] = cardC[1] * ci + pixC[1] * inv;
        pixC[2] = cardC[2] * ci + pixC[2] * inv;
      }
    }

    out[dst] = (pixC[0] + 0.5) | 0;
    out[dst + 1] = (pixC[1] + 0.5) | 0;
    out[dst + 2] = (pixC[2] + 0.5) | 0;
  }
}

function fillInteriorSpans(
  out: Uint8Array,
  startDst: number,
  spanCount: number,
  spanLens: Int32Array,
  spanGx: Int32Array,
  spanT0: Float32Array,
  spanDt: Float32Array,
  rowCardR: Float32Array,
  rowCardG: Float32Array,
  rowCardB: Float32Array,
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
  const {
    out,
    stride,
    PW,
    scale,
    invScale,
    cardX,
    cardY,
    cardW,
    cardH,
    cardCx,
    cardCy,
    cardHx,
    cardHy,
    innerY,
    innerH,
    innerR,
    innerHx,
    innerHy,
    gw,
    gh,
    frameGrid,
    cgw,
    cgh,
    cardGrid,
    compiledShadows,
    shadowRegionTopCss,
    shadowRegionBotCss,
    hasGrain,
    grainVal,
    grainAlp,
    hasFastBand,
    fastInteriorTop,
    fastInteriorBot,
    fastInteriorLeft,
    straightInnerLeftPx,
    straightInnerRightPx,
    leftProf,
    rightProf,
    spanCount,
    spanLens,
    spanGx,
    spanT0,
    spanDt,
    rowFrameR,
    rowFrameG,
    rowFrameB,
    rowCardR,
    rowCardG,
    rowCardB,
    fullFrameGx,
    fullFrameTx,
    fullCardGx,
    fullCardTx,
    fullGrainX,
    paint,
    borderC,
    pixC,
    cardC,
  } = ctx;

  const hairR = paint.cardHairline.r;
  const hairG = paint.cardHairline.g;
  const hairB = paint.cardHairline.b;
  const hairAlpha = paint.cardHairline.a;

  for (let py = pyStart; py < pyEnd; py += 1) {
    const rowOff = py * stride;
    out[rowOff] = 0; // PNG filter = None
    const cssY = (py + 0.5) * invScale;
    const grainRowOff =
      ((((cssY | 0) % grainTileSize) + grainTileSize) % grainTileSize) * grainTileSize;

    blendGridRow(frameGrid, gw, gh, cssY, rowFrameR, rowFrameG, rowFrameB);

    if (hasFastBand && py >= fastInteriorTop && py < fastInteriorBot) {
      blendGridRow(cardGrid, cgw, cgh, cssY - innerY, rowCardR, rowCardG, rowCardB);
      renderMarginBand(ctx, leftProf!, cssY, rowOff, grainRowOff);
      fillInteriorSpans(
        out,
        rowOff + 1 + fastInteriorLeft * 3,
        spanCount,
        spanLens,
        spanGx,
        spanT0,
        spanDt,
        rowCardR,
        rowCardG,
        rowCardB,
      );
      renderMarginBand(ctx, rightProf!, cssY, rowOff, grainRowOff);
      continue;
    }

    if (cssY < shadowRegionTopCss || cssY > shadowRegionBotCss) {
      let dst = rowOff + 1;
      for (let px = 0; px < PW; px += 1, dst += 3) {
        sampleRow1D(rowFrameR, rowFrameG, rowFrameB, fullFrameGx[px], fullFrameTx[px], pixC);
        if (hasGrain) {
          const gIdx = grainRowOff + fullGrainX[px];
          const ga = grainAlp[gIdx];
          if (ga > 0) {
            const gv = grainVal[gIdx];
            const inv = 1 - ga;
            pixC[0] = gv * ga + pixC[0] * inv;
            pixC[1] = gv * ga + pixC[1] * inv;
            pixC[2] = gv * ga + pixC[2] * inv;
          }
        }
        out[dst] = (pixC[0] + 0.5) | 0;
        out[dst + 1] = (pixC[1] + 0.5) | 0;
        out[dst + 2] = (pixC[2] + 0.5) | 0;
      }
      continue;
    }

    const inCardY = cssY >= innerY - 2 && cssY <= innerY + innerH + 2;
    const inInnerYNoHairline = cssY >= innerY + 2 && cssY <= innerY + innerH - 2;
    if (inCardY) {
      blendGridRow(cardGrid, cgw, cgh, cssY - innerY, rowCardR, rowCardG, rowCardB);
    }

    let dst = rowOff + 1;
    for (let px = 0; px < PW; px += 1, dst += 3) {
      if (inInnerYNoHairline && px >= straightInnerLeftPx && px < straightInnerRightPx) {
        sampleRow1D(rowCardR, rowCardG, rowCardB, fullCardGx[px], fullCardTx[px], cardC);
        out[dst] = (cardC[0] + 0.5) | 0;
        out[dst + 1] = (cardC[1] + 0.5) | 0;
        out[dst + 2] = (cardC[2] + 0.5) | 0;
        continue;
      }

      const cssX = (px + 0.5) * invScale;
      sampleRow1D(rowFrameR, rowFrameG, rowFrameB, fullFrameGx[px], fullFrameTx[px], pixC);
      if (hasGrain) {
        const gIdx = grainRowOff + fullGrainX[px];
        const ga = grainAlp[gIdx];
        if (ga > 0) {
          const gv = grainVal[gIdx];
          const inv = 1 - ga;
          pixC[0] = gv * ga + pixC[0] * inv;
          pixC[1] = gv * ga + pixC[1] * inv;
          pixC[2] = gv * ga + pixC[2] * inv;
        }
      }

      const sdOuter = sdRoundedRect(cssX, cssY, cardCx, cardCy, cardHx, cardHy, cardBorderRadius);
      const covOuter = clamp01(0.5 - sdOuter * scale);

      if (covOuter < 1) {
        const outsideMask = 1 - covOuter;
        for (let i = 0; i < compiledShadows.length; i += 1) {
          const s = compiledShadows[i];
          const sa =
            sampleShadow9Slice(s.slice, cssX - s.dx, cssY - s.dy, cardX, cardY, cardW, cardH) *
            s.a *
            outsideMask;
          if (sa > 0.0005) {
            const inv = 1 - sa;
            pixC[0] = s.r * sa + pixC[0] * inv;
            pixC[1] = s.g * sa + pixC[1] * inv;
            pixC[2] = s.b * sa + pixC[2] * inv;
          }
        }
      }

      if (covOuter > 0) {
        const sdInner = sdRoundedRect(cssX, cssY, cardCx, cardCy, innerHx, innerHy, innerR);
        const covInner = clamp01(0.5 - sdInner * scale);

        if (covInner < 1) {
          evalLinearGradient(paint.cardBorder, cssX - cardX, cssY - cardY, cardW, cardH, borderC);
          const ba = borderC[3] * covOuter;
          if (ba > 0) {
            const inv = 1 - ba;
            pixC[0] = borderC[0] * ba + pixC[0] * inv;
            pixC[1] = borderC[1] * ba + pixC[1] * inv;
            pixC[2] = borderC[2] * ba + pixC[2] * inv;
          }
          for (let i = 0; i < paint.insetHighlights.length; i += 1) {
            const ih = paint.insetHighlights[i];
            const sdCut = sdRoundedRect(
              cssX - ih.dx,
              cssY - ih.dy,
              cardCx,
              cardCy,
              cardHx - ih.spread,
              cardHy - ih.spread,
              Math.max(0, cardBorderRadius - ih.spread),
            );
            const ia = covOuter * (1 - clamp01(0.5 - sdCut * scale)) * ih.a;
            if (ia > 0.001) {
              const inv = 1 - ia;
              pixC[0] = ih.r * ia + pixC[0] * inv;
              pixC[1] = ih.g * ia + pixC[1] * inv;
              pixC[2] = ih.b * ia + pixC[2] * inv;
            }
          }
        }

        if (covInner > 0) {
          sampleRow1D(rowCardR, rowCardG, rowCardB, fullCardGx[px], fullCardTx[px], cardC);
          if (sdInner > -1.5) {
            const ha =
              (clamp01(0.5 - sdInner * scale) - clamp01(0.5 - (sdInner + 1) * scale)) * hairAlpha;
            if (ha > 0) {
              const inv = 1 - ha;
              cardC[0] = hairR * ha + cardC[0] * inv;
              cardC[1] = hairG * ha + cardC[1] * inv;
              cardC[2] = hairB * ha + cardC[2] * inv;
            }
          }
          if (covInner >= 1) {
            pixC[0] = cardC[0];
            pixC[1] = cardC[1];
            pixC[2] = cardC[2];
          } else {
            const inv = 1 - covInner;
            pixC[0] = cardC[0] * covInner + pixC[0] * inv;
            pixC[1] = cardC[1] * covInner + pixC[1] * inv;
            pixC[2] = cardC[2] * covInner + pixC[2] * inv;
          }
        }
      }

      out[dst] = (pixC[0] + 0.5) | 0;
      out[dst + 1] = (pixC[1] + 0.5) | 0;
      out[dst + 2] = (pixC[2] + 0.5) | 0;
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

/**
 * Directly renders a SourceShot snapshot (frame gradient, radial glows, film grain,
 * real Gaussian drop shadows, glass border with inset highlights, glass card fill,
 * hairline, and syntax-highlighted code glyphs) into a pre-filtered 24-bit RGB PNG
 * scanline buffer.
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
  const cardCx = cardX + cardW * 0.5;
  const cardCy = cardY + cardH * 0.5;
  const cardHx = cardW * 0.5;
  const cardHy = cardH * 0.5;

  const innerX = cardX + cardBorderWidth;
  const innerY = cardY + cardBorderWidth;
  const innerW = Math.max(1, cardW - cardBorderWidth * 2);
  const innerH = Math.max(1, cardH - cardBorderWidth * 2);
  const innerR = Math.max(0, cardBorderRadius - cardBorderWidth);
  const innerHx = innerW * 0.5;
  const innerHy = innerH * 0.5;

  // 1. Pre-evaluate smooth frame gradients (frameBase + 4 frameGlows) on a coarse grid.
  const gw = Math.max(2, Math.ceil(W / gradientGridStep) + 1);
  const gh = Math.max(2, Math.ceil(H / gradientGridStep) + 1);
  const frameGrid = new Float32Array(gw * gh * 3);
  const tmpC = new Float32Array(4);
  const accC = new Float32Array(4);

  for (let gy = 0; gy < gh; gy += 1) {
    const y = Math.min(H, gy * gradientGridStep);
    for (let gx = 0; gx < gw; gx += 1) {
      const x = Math.min(W, gx * gradientGridStep);
      evalLinearGradient(paint.frameBase, x, y, W, H, accC);
      for (let i = 0; i < paint.frameGlows.length; i += 1) {
        evalRadialGlow(paint.frameGlows[i], x, y, W, H, tmpC);
        blendOverOpaque(accC, tmpC);
      }
      const off = (gy * gw + gx) * 3;
      frameGrid[off] = accC[0];
      frameGrid[off + 1] = accC[1];
      frameGrid[off + 2] = accC[2];
    }
  }

  // 2. Pre-evaluate smooth card interior gradients on a coarse grid.
  const cgw = Math.max(2, Math.ceil(innerW / gradientGridStep) + 1);
  const cgh = Math.max(2, Math.ceil(innerH / gradientGridStep) + 1);
  const cardGrid = new Float32Array(cgw * cgh * 3);
  const ovC = new Float32Array(4);

  for (let gy = 0; gy < cgh; gy += 1) {
    const ly = Math.min(innerH, gy * gradientGridStep);
    for (let gx = 0; gx < cgw; gx += 1) {
      const lx = Math.min(innerW, gx * gradientGridStep);
      accC[0] = paint.cardFillTint.r;
      accC[1] = paint.cardFillTint.g;
      accC[2] = paint.cardFillTint.b;
      accC[3] = 1;
      evalLinearGradient(paint.cardFill, lx, ly, innerW, innerH, tmpC);
      blendOverOpaque(accC, tmpC);
      for (let i = 0; i < paint.cardGlows.length; i += 1) {
        evalRadialGlow(paint.cardGlows[i], lx, ly, innerW, innerH, tmpC);
        blendOverOpaque(accC, tmpC);
      }
      evalLinearGradient(paint.cardOverlayLinear, lx, ly, innerW, innerH, ovC);
      evalRadialGlow(paint.cardOverlayRadial, lx, ly, innerW, innerH, tmpC);
      blendOverAlpha(ovC, tmpC);
      ovC[3] *= paint.cardOverlayOpacity;
      blendOverOpaque(accC, ovC);

      const off = (gy * cgw + gx) * 3;
      cardGrid[off] = accC[0];
      cardGrid[off + 1] = accC[1];
      cardGrid[off + 2] = accC[2];
    }
  }

  // 3. Prepare 9-slice exact Gaussian shadows & grain tile lookup tables.
  const compiledShadows: CompiledShadow[] = paint.shadows.map((shadow) => ({
    ...shadow,
    slice: getShadow9Slice(cardBorderRadius, shadow.sigma),
  }));

  let maxShadowTopPad = 0;
  let maxShadowBotPad = 0;
  for (const shadow of compiledShadows) {
    maxShadowTopPad = Math.max(maxShadowTopPad, shadow.slice.pad - shadow.dy);
    maxShadowBotPad = Math.max(maxShadowBotPad, shadow.slice.pad + shadow.dy);
  }
  const shadowRegionTopCss = cardY - maxShadowTopPad - 2;
  const shadowRegionBotCss = cardY + cardH + maxShadowBotPad + 2;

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

  // 4. Precompute 1D left/right margin profiles & flat typed-array interior span table.
  const fastInteriorTop = Math.min(PH, Math.max(0, Math.ceil((innerY + innerR + 2) * scale)));
  const fastInteriorBot = Math.min(
    PH,
    Math.max(0, Math.floor((innerY + innerH - innerR - 2) * scale)),
  );
  const fastInteriorLeft = Math.min(PW, Math.max(0, Math.ceil((innerX + 2) * scale)));
  const fastInteriorRight = Math.min(PW, Math.max(0, Math.floor((innerX + innerW - 2) * scale)));
  const straightInnerLeftPx = Math.min(PW, Math.max(0, Math.ceil((innerX + innerR + 2) * scale)));
  const straightInnerRightPx = Math.min(
    PW,
    Math.max(0, Math.floor((innerX + innerW - innerR - 2) * scale)),
  );
  const hasFastBand = fastInteriorBot > fastInteriorTop && fastInteriorRight > fastInteriorLeft;

  const makeMarginProfile = (pxStart: number, pxEnd: number): MarginProfile => {
    const count = Math.max(0, pxEnd - pxStart);
    const covOuter = new Float32Array(count);
    const covInner = new Float32Array(count);
    const hairA = new Float32Array(count);
    const shadowR = new Float32Array(count);
    const shadowG = new Float32Array(count);
    const shadowB = new Float32Array(count);
    const shadowInv = new Float32Array(count);
    const insetR = new Float32Array(count);
    const insetG = new Float32Array(count);
    const insetB = new Float32Array(count);
    const insetInv = new Float32Array(count);
    const frameGx = new Int32Array(count);
    const frameTx = new Float32Array(count);
    const cardGx = new Int32Array(count);
    const cardTx = new Float32Array(count);
    const grainX = new Int32Array(count);
    const midCssY = cardCy;

    for (let i = 0; i < count; i += 1) {
      const px = pxStart + i;
      const cssX = (px + 0.5) * invScale;
      grainX[i] = (((cssX | 0) % grainTileSize) + grainTileSize) % grainTileSize;

      const fFx = cssX / gradientGridStep;
      let fgx = fFx | 0;
      if (fgx >= gw - 1) fgx = gw - 2;
      if (fgx < 0) fgx = 0;
      frameGx[i] = fgx;
      frameTx[i] = clamp01(fFx - fgx);

      const cFx = (cssX - innerX) / gradientGridStep;
      let cgx = cFx | 0;
      if (cgx >= cgw - 1) cgx = cgw - 2;
      if (cgx < 0) cgx = 0;
      cardGx[i] = cgx;
      cardTx[i] = clamp01(cFx - cgx);

      const sdO = sdRoundedRect(cssX, midCssY, cardCx, cardCy, cardHx, cardHy, cardBorderRadius);
      const co = clamp01(0.5 - sdO * scale);
      covOuter[i] = co;

      let sr = 0;
      let sg = 0;
      let sb = 0;
      let sinv = 1;
      if (co < 1) {
        const outMask = 1 - co;
        for (let sIdx = 0; sIdx < compiledShadows.length; sIdx += 1) {
          const s = compiledShadows[sIdx];
          const sa =
            sampleShadow9Slice(s.slice, cssX - s.dx, midCssY - s.dy, cardX, cardY, cardW, cardH) *
            s.a *
            outMask;
          if (sa > 0.0005) {
            const inv = 1 - sa;
            sr = s.r * sa + sr * inv;
            sg = s.g * sa + sg * inv;
            sb = s.b * sa + sb * inv;
            sinv *= inv;
          }
        }
      }
      shadowR[i] = sr;
      shadowG[i] = sg;
      shadowB[i] = sb;
      shadowInv[i] = sinv;

      if (co > 0) {
        const sdI = sdRoundedRect(cssX, midCssY, cardCx, cardCy, innerHx, innerHy, innerR);
        const ci = clamp01(0.5 - sdI * scale);
        covInner[i] = ci;

        if (sdI > -1.5 && ci > 0) {
          hairA[i] =
            (clamp01(0.5 - sdI * scale) - clamp01(0.5 - (sdI + 1) * scale)) * paint.cardHairline.a;
        }

        let ir = 0;
        let ig = 0;
        let ib = 0;
        let iinv = 1;
        if (ci < 1) {
          for (let hIdx = 0; hIdx < paint.insetHighlights.length; hIdx += 1) {
            const ih = paint.insetHighlights[hIdx];
            const sdCut = sdRoundedRect(
              cssX - ih.dx,
              midCssY - ih.dy,
              cardCx,
              cardCy,
              cardHx - ih.spread,
              cardHy - ih.spread,
              Math.max(0, cardBorderRadius - ih.spread),
            );
            const ia = co * (1 - clamp01(0.5 - sdCut * scale)) * ih.a;
            if (ia > 0.001) {
              const inv = 1 - ia;
              ir = ih.r * ia + ir * inv;
              ig = ih.g * ia + ig * inv;
              ib = ih.b * ia + ib * inv;
              iinv *= inv;
            }
          }
        }
        insetR[i] = ir;
        insetG[i] = ig;
        insetB[i] = ib;
        insetInv[i] = iinv;
      } else {
        insetInv[i] = 1;
      }
    }

    return {
      pxStart,
      count,
      covOuter,
      covInner,
      hairA,
      shadowR,
      shadowG,
      shadowB,
      shadowInv,
      insetR,
      insetG,
      insetB,
      insetInv,
      frameGx,
      frameTx,
      cardGx,
      cardTx,
      grainX,
    };
  };

  const spanLensArr: number[] = [];
  const spanGxArr: number[] = [];
  const spanT0Arr: number[] = [];
  const spanDtArr: number[] = [];
  let leftProf: MarginProfile | undefined;
  let rightProf: MarginProfile | undefined;

  if (hasFastBand) {
    leftProf = makeMarginProfile(0, fastInteriorLeft);
    rightProf = makeMarginProfile(fastInteriorRight, PW);

    let px = fastInteriorLeft;
    while (px < fastInteriorRight) {
      const fx = ((px + 0.5) * invScale - innerX) / gradientGridStep;
      let gx = fx | 0;
      if (gx < 0) gx = 0;
      if (gx >= cgw - 1) gx = cgw - 2;
      const nextGridCssX = innerX + (gx + 1) * gradientGridStep;
      let pxEnd = Math.min(fastInteriorRight, Math.ceil(nextGridCssX * scale - 0.5));
      if (pxEnd <= px) pxEnd = px + 1;
      const len = pxEnd - px;
      const t0 = clamp01(fx - gx);
      const t1 = clamp01(((pxEnd - 1 + 0.5) * invScale - innerX) / gradientGridStep - gx);
      spanLensArr.push(len);
      spanGxArr.push(gx);
      spanT0Arr.push(t0);
      spanDtArr.push(len > 1 ? (t1 - t0) / (len - 1) : 0);
      px = pxEnd;
    }
  }

  const fullFrameGx = new Int32Array(PW);
  const fullFrameTx = new Float32Array(PW);
  const fullCardGx = new Int32Array(PW);
  const fullCardTx = new Float32Array(PW);
  const fullGrainX = new Int32Array(PW);
  for (let px = 0; px < PW; px += 1) {
    const cssX = (px + 0.5) * invScale;
    fullGrainX[px] = (((cssX | 0) % grainTileSize) + grainTileSize) % grainTileSize;
    const fFx = cssX / gradientGridStep;
    let fgx = fFx | 0;
    if (fgx >= gw - 1) fgx = gw - 2;
    if (fgx < 0) fgx = 0;
    fullFrameGx[px] = fgx;
    fullFrameTx[px] = clamp01(fFx - fgx);

    const cFx = (cssX - innerX) / gradientGridStep;
    let cgx = cFx | 0;
    if (cgx >= cgw - 1) cgx = cgw - 2;
    if (cgx < 0) cgx = 0;
    fullCardGx[px] = cgx;
    fullCardTx[px] = clamp01(cFx - cgx);
  }

  const ctx: RenderContext = {
    out,
    stride,
    PW,
    PH,
    scale,
    invScale,
    cardX,
    cardY,
    cardW,
    cardH,
    cardCx,
    cardCy,
    cardHx,
    cardHy,
    innerX,
    innerY,
    innerW,
    innerH,
    innerR,
    innerHx,
    innerHy,
    gw,
    gh,
    frameGrid,
    cgw,
    cgh,
    cardGrid,
    compiledShadows,
    shadowRegionTopCss,
    shadowRegionBotCss,
    hasGrain,
    grainVal,
    grainAlp,
    hasFastBand,
    fastInteriorTop,
    fastInteriorBot,
    fastInteriorLeft,
    straightInnerLeftPx,
    straightInnerRightPx,
    leftProf,
    rightProf,
    spanCount: spanLensArr.length,
    spanLens: Int32Array.from(spanLensArr),
    spanGx: Int32Array.from(spanGxArr),
    spanT0: Float32Array.from(spanT0Arr),
    spanDt: Float32Array.from(spanDtArr),
    rowFrameR: new Float32Array(gw),
    rowFrameG: new Float32Array(gw),
    rowFrameB: new Float32Array(gw),
    rowCardR: new Float32Array(cgw),
    rowCardG: new Float32Array(cgw),
    rowCardB: new Float32Array(cgw),
    fullFrameGx,
    fullFrameTx,
    fullCardGx,
    fullCardTx,
    fullGrainX,
    paint,
    borderC: new Float32Array(4),
    pixC: new Float32Array(3),
    cardC: new Float32Array(3),
  };

  // 5. Render scanlines synchronously (or in cooperative chunks when yielding for animations).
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

  // 6. Blit code glyphs clipped cleanly to the inner card bounds (`overflow: hidden`).
  blitPlacedGlyphs(
    out,
    stride,
    PW,
    PH,
    innerX,
    innerY,
    innerW,
    innerH,
    scale,
    placedLines,
    glyphBitmaps,
  );

  return { scanlines, outWidth: PW, outHeight: PH };
}
