import { copyFile, cp, mkdtemp, rm } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vite-plus/test";
import { themeOptions } from "@sourceshot/core";
import { createSnapshotRenderer } from "./renderer.ts";

const require = createRequire(import.meta.url);

describe("createSnapshotRenderer (WASM)", () => {
  let tempAssetsDir: string;

  beforeAll(async () => {
    tempAssetsDir = await mkdtemp(join(tmpdir(), "sourceshot-vscode-test-"));
    const wasmSrc = require.resolve("@resvg/resvg-wasm/index_bg.wasm");
    const renderPkg = require.resolve("@sourceshot/render/package.json");
    await copyFile(wasmSrc, join(tempAssetsDir, "resvg.wasm"));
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
});
