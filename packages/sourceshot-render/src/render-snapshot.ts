import satori from "satori";
import type { ReactNode } from "react";
import {
  type AppTheme,
  type CodeLanguage,
  getSnapshotPixelRatio,
  getThemeDefinition,
  renderCodeTokens,
} from "@sourceshot/core";
import { clipLines, maxColumns, toCodeLines, trimTrailingBlankLines } from "./code-lines.ts";
import { buildElementTree } from "./element-tree.ts";
import { loadCodeFonts } from "./fonts.ts";
import { type SvgRasterizer, defaultGrainStrength, getGrainTile } from "./grain.ts";
import { computeLayout } from "./layout-metrics.ts";
import { optimizeSatoriSvg } from "./optimize-svg.ts";
import { resolveThemeStyle } from "./theme-style.ts";

export type RenderOptions = {
  code: string;
  language: CodeLanguage;
  theme: AppTheme;
  viewport?: number;
  maxCardWidth?: number;
  grainStrength?: number;
  scale?: number;
  /** Optional pixel area ceiling for automatic pixel ratio (ignored when `scale` is explicit). */
  maxPixelArea?: number;
  /** Replaces expensive SVG blur filters with smooth multi-layer vector shadows for fast WASM rasterization. */
  fastShadows?: boolean;
  fontsDir?: string;
  rasterizeSvg: SvgRasterizer;
};

export type RenderSvgResult = {
  svg: string;
  width: number;
  height: number;
  pixelRatio: number;
};

export type RenderResult = { png: Buffer; svg: string; width: number; height: number };

export async function renderSnapshotSvg({
  code,
  language,
  theme,
  viewport,
  maxCardWidth,
  grainStrength = defaultGrainStrength,
  scale,
  maxPixelArea,
  fastShadows = false,
  fontsDir,
  rasterizeSvg,
}: RenderOptions): Promise<RenderSvgResult> {
  const style = resolveThemeStyle(theme);
  const themeDefinition = getThemeDefinition(theme);
  const [{ tokens }, grainTileUri, fonts] = await Promise.all([
    renderCodeTokens(code, language, theme),
    getGrainTile(rasterizeSvg),
    loadCodeFonts(fontsDir),
  ]);
  const lines = trimTrailingBlankLines(toCodeLines(tokens, style.codeForeground));
  const layout = computeLayout({
    columns: maxColumns(lines),
    lines: lines.length,
    viewport,
    maxCardWidth,
  });

  const rawSvg = await satori(
    buildElementTree({
      lines: clipLines(lines, layout.visibleColumns),
      layout,
      style,
      grainStrength,
      grainTileUri,
    }) as unknown as ReactNode,
    { width: layout.width, height: layout.height, fonts },
  );
  const svg = optimizeSatoriSvg(rawSvg, {
    width: layout.width,
    height: layout.height,
    ...(fastShadows
      ? {
          fastShadows: {
            color: themeDefinition.variables["--glass-dark"],
            opacityScale: themeDefinition.colorScheme === "dark" ? 1 : 0.65,
          },
        }
      : {}),
  });

  const autoRatio = getSnapshotPixelRatio(layout.width, layout.height);
  const cappedAutoRatio =
    maxPixelArea === undefined
      ? autoRatio
      : Math.max(1, Math.min(autoRatio, Math.sqrt(maxPixelArea / (layout.width * layout.height))));
  const pixelRatio = scale ?? cappedAutoRatio;

  return { svg, width: layout.width, height: layout.height, pixelRatio };
}

export async function renderSnapshot(options: RenderOptions): Promise<RenderResult> {
  const { svg, width, height, pixelRatio } = await renderSnapshotSvg(options);
  const pngBytes = await options.rasterizeSvg(svg, pixelRatio);
  const png = Buffer.isBuffer(pngBytes) ? pngBytes : Buffer.from(pngBytes);

  return { png, svg, width, height };
}
