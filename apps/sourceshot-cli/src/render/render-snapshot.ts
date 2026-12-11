import { Resvg } from "@resvg/resvg-js";
import {
  type FontStyleId,
  type RawSvgRasterizer,
  type RenderOptions as BaseRenderOptions,
  type RenderResult,
  renderSnapshot as renderSharedSnapshot,
  resolveCodeFontPaths,
} from "@sourceshot/render";

export type RenderOptions = Omit<
  BaseRenderOptions,
  "atlasCacheKey" | "fontsDir" | "rasterizeRawSvg" | "rasterizeSvg"
>;
export type { RenderResult };

const codeFontPaths = resolveCodeFontPaths();

const rasterizeRawSvg: RawSvgRasterizer = (svg, options) => {
  const fontFiles = options?.fontStyleIds?.map((id: FontStyleId) => codeFontPaths[id]);
  const resvg = new Resvg(svg, {
    font: {
      loadSystemFonts: false,
      ...(fontFiles && fontFiles.length > 0 ? { fontFiles } : {}),
    },
    ...(options?.zoom === undefined ? {} : { fitTo: { mode: "zoom", value: options.zoom } }),
  });

  const rendered = resvg.render();
  return {
    pixels: rendered.pixels,
    width: rendered.width,
    height: rendered.height,
  };
};

export function renderSnapshot(options: RenderOptions): Promise<RenderResult> {
  return renderSharedSnapshot({
    ...options,
    atlasCacheKey: "cli",
    rasterizeRawSvg,
  });
}
