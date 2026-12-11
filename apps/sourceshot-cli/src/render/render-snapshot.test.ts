import { spawnSync } from "node:child_process";
import { performance } from "node:perf_hooks";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vite-plus/test";
import { renderSnapshot } from "./render-snapshot.ts";

function buildSyntheticCode(lineCount: number) {
  return Array.from(
    { length: lineCount },
    (_, i) =>
      `export const item_${i} = (value: number): string => value !== ${i} ? \`row-\${value}\` : "ok"; // line ${i + 1}`,
  ).join("\n");
}

describe("renderSnapshot (CLI)", () => {
  it("renders a one-line snippet to PNG at the default scale", () => {
    // Exercise the native rasterizer in a child so an abort is reported as a test failure.
    const cli = fileURLToPath(new URL("../index.ts", import.meta.url));
    const result = spawnSync(process.execPath, [cli, "--stdout"], { input: "const a = 1;\n" });

    expect(result.status, result.stderr.toString()).toBe(0);
    expect(result.stdout.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a");
  });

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

  it("renders a 200-line TypeScript file in sub-second time", async () => {
    const code = buildSyntheticCode(200);
    const start = performance.now();
    const result = await renderSnapshot({
      code,
      language: "typescript",
      theme: "mono-dark",
    });
    const elapsedMs = performance.now() - start;

    expect(result.width).toBeGreaterThan(500);
    expect(result.height).toBeGreaterThan(4500);
    expect(result.png.subarray(0, 8)).toEqual(
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    );
    expect(elapsedMs).toBeLessThan(1000);
  });
});
