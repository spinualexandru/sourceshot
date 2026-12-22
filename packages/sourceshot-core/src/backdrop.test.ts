import { describe, expect, it } from "vite-plus/test";
import { getBackdrop, getBackdropCss } from "./backdrop.ts";
import { themeOptions } from "./theme-definitions.ts";

describe("backdrop", () => {
  it.each(themeOptions.map((theme) => theme.value))("resolves plain hex stops for %s", (theme) => {
    const { base, folds } = getBackdrop(theme);

    for (const stops of [base, ...folds.map((fold) => fold.stops)]) {
      expect(stops.map((stop) => stop.at)).toEqual(
        stops.map((stop) => stop.at).toSorted((a, b) => a - b),
      );
      for (const { color } of stops) {
        expect(color).toMatch(/^#(?:[\da-f]{6}|[\da-f]{8})$/);
      }
    }
    // The base has to be opaque: nothing is painted beneath it.
    expect(base.every((stop) => stop.color.length === 7)).toBe(true);
  });

  it("lists CSS layers front to back, ending in the base", () => {
    const { folds } = getBackdrop("sunset");
    const layers = getBackdropCss("sunset").split(/, (?=radial-|linear-)/);
    const front = folds[folds.length - 1];

    expect(layers).toHaveLength(folds.length + 1);
    expect(layers[0]).toContain(`circle at ${front.x}% ${front.y}%`);
    expect(layers[folds.length]).toMatch(/^linear-gradient\(135deg, #/);
  });
});
