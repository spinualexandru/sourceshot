import { describe, expect, it } from "vite-plus/test";
import { themeOptions } from "@sourceshot/core";
import {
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
      expect(paint.shadows).toHaveLength(3);
      expect(paint.paneShades).toHaveLength(2);
      expect(paint.paneSaturation).toBeGreaterThan(0);
      expect(paint.grainOpacity).toBeGreaterThan(0);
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

  it("fades smoothly to nothing around a rectangle shorter than the blur", () => {
    // A one-line card is about 125px tall, well under the ambient shadow's reach.
    const slice = getShadow9Slice(32, 30);
    const column = Array.from({ length: 401 }, (_, y) =>
      sampleShadow9Slice(slice, 300, y, 40, 140, 520, 121),
    );
    const steps = column.slice(1).map((value, i) => Math.abs(value - column[i]));

    expect(Math.max(...steps)).toBeLessThan(0.02);
    expect(column[200]).toBeCloseTo(column[201], 2);
    expect(column[150]).toBeCloseTo(column[251], 2);
    expect(column[0]).toBeLessThan(0.01);
    expect(column[400]).toBeLessThan(0.01);
  });
});
