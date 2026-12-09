import { describe, expect, it } from "vite-plus/test";
import { renderSnapshot } from "./render-snapshot.ts";

describe("renderSnapshot (CLI)", () => {
  it("renders a valid PNG buffer with native resvg", async () => {
    const result = await renderSnapshot({
      code: 'const hello = "world";\nconsole.log(hello);',
      language: "typescript",
      theme: "mono-dark",
      scale: 1,
    });

    expect(result.width).toBeGreaterThan(0);
    expect(result.height).toBeGreaterThan(0);
    expect(result.svg).toContain("<svg");
    // PNG magic bytes: 89 50 4E 47 0D 0A 1A 0A
    expect(result.png.subarray(0, 8)).toEqual(
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    );
  });
});
