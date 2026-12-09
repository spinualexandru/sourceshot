export {
  type CodeLine,
  type CodeSpan,
  clipLines,
  maxColumns,
  toCodeLines,
  trimTrailingBlankLines,
} from "./code-lines.ts";
export { type Rgba, adjust, alpha, fade, mix, parseColor, toRgba } from "./color.ts";
export { type TreeInput, buildElementTree } from "./element-tree.ts";
export { type LoadedFont, codeCharAdvanceRatio, codeFontFamily, loadCodeFonts } from "./fonts.ts";
export {
  type SvgRasterizer,
  defaultGrainStrength,
  getGrainTile,
  grainSvg,
  grainTileSize,
} from "./grain.ts";
export { type Element, type Style, h, layer } from "./h.ts";
export { inferLanguage } from "./infer-language.ts";
export { type Layout, type LayoutInput, computeLayout } from "./layout-metrics.ts";
export {
  type FastShadowOptions,
  type OptimizeSvgOptions,
  optimizeSatoriSvg,
} from "./optimize-svg.ts";
export {
  type RenderOptions,
  type RenderResult,
  type RenderSvgResult,
  renderSnapshot,
  renderSnapshotSvg,
} from "./render-snapshot.ts";
export { type ThemeStyle, resolveThemeStyle } from "./theme-style.ts";
