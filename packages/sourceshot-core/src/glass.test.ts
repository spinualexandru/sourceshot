import { describe, expect, it } from "vite-plus/test";
import { createBackdropGrid, getBackdropGradients } from "./backdrop.ts";
import { createGrid } from "./color-grid.ts";
import { createGlassPainter, paneInset, renderGlassPixels } from "./glass.ts";
import { themeOptions } from "./theme-definitions.ts";

const width = 640;
const height = 320;
const card = { theme: "mono-dark", width, height, scale: 2, x: 60, y: 60 } as const;

function sample(paint: ReturnType<typeof createGlassPainter>, x: number, y: number) {
  const out = new Float32Array(4);
  paint(x, y, out);
  return [...out];
}

describe("glass rim", () => {
  it.each(themeOptions)("covers only the bevel of $value", ({ value }) => {
    const backdrop = createBackdropGrid(getBackdropGradients(value), 760, 440);
    const paint = createGlassPainter({ ...card, theme: value, backdrop });

    expect(sample(paint, 2, 2)[3], "outside the rounded corner").toBe(0);
    expect(sample(paint, width / 2, paneInset / 2)[3], "on the bevel").toBeCloseTo(1, 5);
    expect(sample(paint, width / 2, height / 2)[3], "over the code").toBe(0);

    for (let x = 0; x < width; x += 7) {
      for (const channel of sample(paint, x, 3)) {
        expect(channel).toBeGreaterThanOrEqual(0);
        expect(channel).toBeLessThanOrEqual(255);
      }
    }
  });

  it("bends the scene, most at the outline", () => {
    // Dark on the left half of the scene and light on the right, meeting well inside the card.
    const backdrop = createGrid(760, 440, (x, _y, out) => out.fill(x < 120 ? 0 : 200));
    const paint = createGlassPainter({ ...card, backdrop });
    const y = height / 2;

    // Straight through, both points would show the dark half.
    expect(sample(paint, 3, y)[1]).toBeGreaterThan(100);
    expect(sample(paint, paneInset - 2, y)[1]).toBeLessThan(40);
  });

  it("lights the corner facing the light more than its neighbours", () => {
    const backdrop = createGrid(760, 440, (_x, _y, out) => out.fill(60));
    const { pixels, width: pixelWidth } = renderGlassPixels({ ...card, backdrop });
    const brightest = (left: number, top: number) => {
      let best = 0;
      for (let y = top * 2; y < (top + 40) * 2; y += 1) {
        for (let x = left * 2; x < (left + 40) * 2; x += 1) {
          const offset = (y * pixelWidth + x) * 4;
          // Antialiased pixels on the outline carry the colour of light at hardly any strength.
          if (pixels[offset + 3] > 250) {
            best = Math.max(best, pixels[offset + 1]);
          }
        }
      }
      return best;
    };

    expect(brightest(0, 0)).toBeGreaterThan(brightest(width - 40, 0) + 40);
    expect(brightest(0, 0)).toBeGreaterThan(brightest(0, height - 40) + 40);
  });

  it("fits small glass, such as a button, without covering its label", () => {
    const backdrop = createGrid(760, 440, (_x, _y, out) => out.fill(60));
    const pill = { ...card, width: 104, height: 48, radius: 999, bevel: 4 };
    const paint = createGlassPainter({ ...pill, backdrop });

    expect(sample(paint, 52, 2)[3]).toBeCloseTo(1, 5);
    expect(sample(paint, 52, 8)[3]).toBe(0);
    expect(sample(paint, 2, 2)[3]).toBe(0);
    expect(sample(paint, 2, 24)[3]).toBeCloseTo(1, 5);
  });
});
