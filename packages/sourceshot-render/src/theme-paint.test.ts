import { describe, expect, it } from "vite-plus/test";
import { themeOptions } from "@sourceshot/core";
import {
  evalLinearGradient,
  evalRadialGlow,
  getShadow9Slice,
  resolveThemePaint,
  sampleShadow9Slice,
  sdRoundedRect,
} from "./theme-paint.ts";

describe("theme-paint", () => {
  it.each(themeOptions.map((option) => option.value))(
    "resolves finite structured paint parameters for %s",
    (theme) => {
      const paint = resolveThemePaint(theme);
      expect(paint.frameBase.stops.length).toBeGreaterThanOrEqual(4);
      expect(paint.frameGlows).toHaveLength(4);
      expect(paint.cardGlows).toHaveLength(2);
      expect(paint.shadows).toHaveLength(2);
      expect(paint.insetHighlights).toHaveLength(2);
      expect(paint.grainOpacity).toBeGreaterThan(0);

      const sample = new Float32Array(4);
      evalLinearGradient(paint.frameBase, 100, 100, 800, 600, sample);
      expect(sample[3]).toBeCloseTo(1, 3);
      evalRadialGlow(paint.frameGlows[0], 100, 100, 800, 600, sample);
      expect(sample[3]).toBeGreaterThanOrEqual(0);
      expect(sample[3]).toBeLessThanOrEqual(1);
    },
  );

  it("computes signed rounded-rect distances and smooth 9-slice Gaussian shadow falloff", () => {
    // Center is strictly inside (-radius or deeper), outside edge is positive.
    expect(sdRoundedRect(50, 50, 50, 50, 40, 30, 10)).toBe(-30);
    expect(sdRoundedRect(90, 50, 50, 50, 40, 30, 10)).toBe(0);
    expect(sdRoundedRect(100, 50, 50, 50, 40, 30, 10)).toBe(10);

    const slice = getShadow9Slice(32, 23);
    const inside = sampleShadow9Slice(slice, 200, 200, 64, 64, 400, 400);
    const edge = sampleShadow9Slice(slice, 64, 200, 64, 64, 400, 400);
    const farOutside = sampleShadow9Slice(slice, 0, 200, 64, 64, 400, 400);

    expect(inside).toBeGreaterThan(0.95);
    expect(edge).toBeGreaterThan(0.4);
    expect(edge).toBeLessThan(0.6);
    expect(farOutside).toBeLessThan(0.05);
  });
});
