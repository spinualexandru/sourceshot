import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { promisify } from "node:util";
import { brotliDecompress } from "node:zlib";
import { Resvg, initWasm } from "@resvg/resvg-wasm";
import { warmupHighlighter } from "@sourceshot/core";
import {
  type FontStyleId,
  type RawSvgRasterizer,
  type RenderOptions as SharedRenderOptions,
  type RenderResult,
  type RenderSvgResult,
  getGrainTilePixels,
  loadCodeFonts,
  renderSnapshot as renderSharedSnapshot,
  renderSnapshotSvg as renderSharedSnapshotSvg,
} from "@sourceshot/render";

export type ExtensionRenderOptions = Omit<
  SharedRenderOptions,
  "atlasCacheKey" | "fontsDir" | "rasterizeRawSvg" | "rasterizeSvg"
>;
export type { RenderResult, RenderSvgResult };

const decompress = promisify(brotliDecompress);
let wasmReadyPromise: Promise<void> | undefined;

function ensureWasmInitialized(wasmPath: string) {
  wasmReadyPromise ??= readFile(wasmPath)
    .then((bytes) => decompress(bytes))
    .then((wasm) => initWasm(wasm));
  return wasmReadyPromise;
}

/**
 * Pixel area ceiling for automatic DPI scaling in the VS Code extension.
 * 8 MP gives full 2× Retina on files up to ~70 lines while keeping 200+ line
 * snapshots crisp and comfortably under 200 ms.
 */
const defaultWasmMaxPixelArea = 8_000_000;

export function createSnapshotRenderer(assetsDir: string) {
  const wasmPath = join(assetsDir, "resvg.wasm.br");
  const fontsDir = join(assetsDir, "fonts");

  let fontBuffersPromise: Promise<readonly Uint8Array[]> | undefined;
  const getFontBuffers = () => {
    fontBuffersPromise ??= loadCodeFonts(fontsDir).then((fonts) =>
      fonts.map((font) => new Uint8Array(font.data)),
    );
    return fontBuffersPromise;
  };

  const rasterizeRawSvg: RawSvgRasterizer = async (svg, options) => {
    const [, fontBuffers] = await Promise.all([
      ensureWasmInitialized(wasmPath),
      options?.fontStyleIds && options.fontStyleIds.length > 0
        ? getFontBuffers()
        : Promise.resolve(undefined),
    ]);

    const selectedBuffers =
      fontBuffers && options?.fontStyleIds
        ? options.fontStyleIds.map((id: FontStyleId) => fontBuffers[id])
        : undefined;

    const resvg = new Resvg(svg, {
      font: {
        loadSystemFonts: false,
        ...(selectedBuffers && selectedBuffers.length > 0 ? { fontBuffers: selectedBuffers } : {}),
      },
      ...(options?.zoom === undefined ? {} : { fitTo: { mode: "zoom", value: options.zoom } }),
    });

    try {
      const rendered = resvg.render();
      try {
        // Copy out of WASM linear memory before freeing.
        return {
          pixels: new Uint8Array(rendered.pixels),
          width: rendered.width,
          height: rendered.height,
        };
      } finally {
        rendered.free();
      }
    } finally {
      resvg.free();
    }
  };

  const rasterizeSvg = async (svg: string, zoom?: number): Promise<Uint8Array> => {
    await ensureWasmInitialized(wasmPath);
    const fontBuffers = await getFontBuffers();

    const resvg = new Resvg(svg, {
      font: { loadSystemFonts: false, fontBuffers: [...fontBuffers] },
      ...(zoom === undefined ? {} : { fitTo: { mode: "zoom", value: zoom } }),
    });

    try {
      const rendered = resvg.render();
      try {
        return Buffer.from(rendered.asPng());
      } finally {
        rendered.free();
      }
    } finally {
      resvg.free();
    }
  };

  const warmup = async (): Promise<void> => {
    await Promise.all([
      warmupHighlighter(),
      ensureWasmInitialized(wasmPath),
      getFontBuffers(),
      getGrainTilePixels(rasterizeRawSvg),
    ]);
  };

  const renderSvg = (options: ExtensionRenderOptions): Promise<RenderSvgResult> =>
    renderSharedSnapshotSvg({
      maxPixelArea: defaultWasmMaxPixelArea,
      ...options,
      fontsDir,
      rasterizeSvg,
    });

  const renderPng = (options: ExtensionRenderOptions): Promise<RenderResult> =>
    renderSharedSnapshot({
      maxPixelArea: defaultWasmMaxPixelArea,
      yieldToEventLoop: true,
      ...options,
      atlasCacheKey: `vscode:${assetsDir}`,
      fontsDir,
      rasterizeRawSvg,
    });

  return {
    rasterizeRawSvg,
    rasterizeSvg,
    renderPng,
    renderSvg,
    warmup,
  };
}
