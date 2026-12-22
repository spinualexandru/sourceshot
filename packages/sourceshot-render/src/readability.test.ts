import {
  type Rgba,
  cardBorderWidth,
  cardPadding,
  editorPadding,
  parseColor,
  themeOptions,
} from "@sourceshot/core";
import { describe, expect, it } from "vite-plus/test";
import { compositeSnapshot } from "./compositor.ts";
import { computeLayout } from "./layout-metrics.ts";
import { resolveThemePaint } from "./theme-paint.ts";

type Rgb = Pick<Rgba, "r" | "g" | "b">;

/** WCAG AA for body text. */
const minimumContrast = 4.5;

function luminance({ r, g, b }: Rgb) {
  const [lr, lg, lb] = [r, g, b].map((channel) => {
    const value = channel / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * lr + 0.7152 * lg + 0.0722 * lb;
}

function contrast(a: Rgb, b: Rgb) {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

/** Colours of the empty glass wherever code can sit, for one card shape. */
async function sampleGlass(theme: (typeof themeOptions)[number]["value"], columns: number) {
  const layout = computeLayout({ columns, lines: 24 });
  const { outHeight, outWidth, scanlines } = await compositeSnapshot({
    layout,
    paint: resolveThemePaint(theme),
    scale: 1,
    grainStrength: 0,
    placedLines: [],
    glyphBitmaps: new Map(),
  });
  const inset = cardBorderWidth + cardPadding + editorPadding;
  const left = Math.ceil((outWidth - layout.cardWidth) / 2 + inset);
  const top = Math.ceil((outHeight - layout.cardHeight) / 2 + inset);
  const samples: Rgb[] = [];

  for (let y = top; y < outHeight - top; y += 8) {
    for (let x = left; x < outWidth - left; x += 8) {
      const offset = y * (outWidth * 3 + 1) + 1 + x * 3;
      const [r, g, b] = scanlines.subarray(offset, offset + 3);
      samples.push({ r, g, b });
    }
  }

  return samples;
}

describe("code colours on rendered glass", () => {
  // The backdrop shows through the pane, so contrast has to hold on every pixel it produces
  // rather than on the theme's flat card colour.
  it.each(themeOptions)("keeps every token of $value legible", async ({ syntax, value }) => {
    const glass = (await Promise.all([sampleGlass(value, 40), sampleGlass(value, 90)])).flat();

    for (const [token, { color }] of Object.entries(syntax.tokens)) {
      const worst = Math.min(...glass.map((pixel) => contrast(pixel, parseColor(color))));
      expect(worst, `${value} ${token} ${color}`).toBeGreaterThanOrEqual(minimumContrast);
    }
  });
});
