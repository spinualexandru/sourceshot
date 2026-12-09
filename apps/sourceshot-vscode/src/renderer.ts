import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { Resvg, initWasm } from "@resvg/resvg-wasm";
import {
  type RenderOptions as SharedRenderOptions,
  type RenderResult,
  type RenderSvgResult,
  renderSnapshot as renderSharedSnapshot,
  renderSnapshotSvg as renderSharedSnapshotSvg,
} from "@sourceshot/render";

export type ExtensionRenderOptions = Omit<SharedRenderOptions, "fontsDir" | "rasterizeSvg">;
export type { RenderResult, RenderSvgResult };

let wasmReadyPromise: Promise<void> | undefined;

function ensureWasmInitialized(wasmPath: string) {
  wasmReadyPromise ??= readFile(wasmPath).then((bytes) => initWasm(bytes));
  return wasmReadyPromise;
}

const defaultWasmMaxPixelArea = 2_600_000;

export function createSnapshotRenderer(assetsDir: string) {
  const wasmPath = join(assetsDir, "resvg.wasm");
  const fontsDir = join(assetsDir, "fonts");

  const rasterizeSvg = async (svg: string, zoom?: number): Promise<Uint8Array> => {
    await ensureWasmInitialized(wasmPath);

    const resvg = new Resvg(svg, {
      // satori embeds glyphs as outlines, so resvg never needs system fonts.
      font: { loadSystemFonts: false },
      ...(zoom === undefined ? {} : { fitTo: { mode: "zoom", value: zoom } }),
    });

    try {
      const rendered = resvg.render();
      try {
        // Copy out of WASM linear memory before freeing.
        return Buffer.from(rendered.asPng());
      } finally {
        rendered.free();
      }
    } finally {
      resvg.free();
    }
  };

  const renderSvg = (options: ExtensionRenderOptions): Promise<RenderSvgResult> =>
    renderSharedSnapshotSvg({
      fastShadows: true,
      maxPixelArea: defaultWasmMaxPixelArea,
      ...options,
      fontsDir,
      rasterizeSvg,
    });

  const renderPng = (options: ExtensionRenderOptions): Promise<RenderResult> =>
    renderSharedSnapshot({
      fastShadows: true,
      maxPixelArea: defaultWasmMaxPixelArea,
      ...options,
      fontsDir,
      rasterizeSvg,
    });

  return {
    rasterizeSvg,
    renderPng,
    renderSvg,
  };
}
