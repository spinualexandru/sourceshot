import { Resvg } from "@resvg/resvg-js";
import {
  type RenderOptions as BaseRenderOptions,
  type RenderResult,
  renderSnapshot as renderSharedSnapshot,
} from "@sourceshot/render";

export type RenderOptions = Omit<BaseRenderOptions, "fontsDir" | "rasterizeSvg">;
export type { RenderResult };

function rasterizeSvg(svg: string, zoom?: number) {
  return new Resvg(svg, {
    // satori embeds glyphs as outlines, so resvg never needs a font database.
    font: { loadSystemFonts: false },
    ...(zoom === undefined ? {} : { fitTo: { mode: "zoom", value: zoom } }),
  })
    .render()
    .asPng();
}

export function renderSnapshot(options: RenderOptions): Promise<RenderResult> {
  return renderSharedSnapshot({
    ...options,
    rasterizeSvg,
  });
}
