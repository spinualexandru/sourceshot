import { cp, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { performance } from "node:perf_hooks";
import { brotliCompressSync, constants } from "node:zlib";
import { afterAll, beforeAll, describe, expect, it } from "vite-plus/test";
import { themeOptions } from "@sourceshot/core";
import { createSnapshotRenderer } from "./renderer.ts";

const require = createRequire(import.meta.url);

function buildSyntheticCode(lineCount: number) {
  return Array.from(
    { length: lineCount },
    (_, i) =>
      `export const item_${i} = (value: number): string => value !== ${i} ? \`row-\${value}\` : "ok"; // line ${i + 1}`,
  ).join("\n");
}

describe("createSnapshotRenderer (WASM)", () => {
  let tempAssetsDir: string;

  beforeAll(async () => {
    tempAssetsDir = await mkdtemp(join(tmpdir(), "sourceshot-vscode-test-"));
    const wasmSrc = require.resolve("@resvg/resvg-wasm/index_bg.wasm");
    const renderPkg = require.resolve("@sourceshot/render/package.json");
    const wasm = await readFile(wasmSrc);
    const compressedWasm = brotliCompressSync(wasm, {
      params: { [constants.BROTLI_PARAM_QUALITY]: 4 },
    });
    await writeFile(join(tempAssetsDir, "resvg.wasm.br"), compressedWasm);
    await cp(join(dirname(renderPkg), "assets", "fonts"), join(tempAssetsDir, "fonts"), {
      recursive: true,
    });
  });

  afterAll(async () => {
    await rm(tempAssetsDir, { recursive: true, force: true });
  });

  it.each(themeOptions.map((option) => option.value))(
    "renders a valid PNG for the %s theme using resvg-wasm",
    async (theme) => {
      const renderer = createSnapshotRenderer(tempAssetsDir);
      const result = await renderer.renderPng({
        code: "export function add(a: number, b: number) {\n  return a + b;\n}",
        language: "typescript",
        theme,
        scale: 1,
      });

      expect(result.width).toBeGreaterThan(0);
      expect(result.height).toBeGreaterThan(0);
      expect(result.svg).toContain("<svg");
      // Verify standard 8-byte PNG signature
      expect(result.png.subarray(0, 8)).toEqual(
        Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
      );
      expect(result.png.length).toBeGreaterThan(2000);
    },
  );

  it("renders a 200-line TypeScript file in sub-second time using resvg-wasm", async () => {
    const renderer = createSnapshotRenderer(tempAssetsDir);
    await renderer.warmup();
    const code = buildSyntheticCode(200);

    const start = performance.now();
    const result = await renderer.renderPng({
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
