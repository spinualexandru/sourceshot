export {
  type CodeLine,
  type CodeSpan,
  charWidth,
  clipLines,
  maxColumns,
  toCodeLines,
  trimTrailingBlankLines,
} from "./code-lines.ts";
export { type Rgba, adjust, alpha, fade, mix, parseColor, toRgba } from "./color.ts";
export { type CompositeInput, type CompositeResult, compositeSnapshot } from "./compositor.ts";
export { type TreeInput, buildElementTree } from "./element-tree.ts";
export {
  type FontStyleId,
  type LoadedFont,
  codeCharAdvanceRatio,
  codeFontFamily,
  loadCodeFonts,
  resolveCodeFontPaths,
} from "./fonts.ts";
export {
  type GlyphBitmap,
  type GlyphRequest,
  type PlacedGlyph,
  type PreparedCodeLines,
  ensureGlyphAtlas,
  getSubpixelPhaseCount,
  glyphCacheKey,
  prepareCodeLines,
} from "./glyph-atlas.ts";
export {
  type RasterizedPixels,
  type RawSvgRasterizer,
  type SvgRasterizer,
  defaultGrainStrength,
  getGrainTile,
  getGrainTilePixels,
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
export { encodeRgbScanlinesToPng } from "./png-encode.ts";
export {
  type RenderOptions,
  type RenderResult,
  type RenderSvgResult,
  renderSnapshot,
  renderSnapshotSvg,
} from "./render-snapshot.ts";
export { type DirectSvgInput, buildSnapshotSvg } from "./snapshot-svg.ts";
export {
  type GradientStop,
  type InsetHighlightSpec,
  type LinearGradientSpec,
  type RadialGlowSpec,
  type Shadow9Slice,
  type ShadowSpec,
  type ThemePaint,
  evalLinearGradient,
  evalRadialGlow,
  getShadow9Slice,
  resolveThemePaint,
  sampleShadow9Slice,
  sdRoundedRect,
} from "./theme-paint.ts";
export { type ThemeStyle, resolveThemeStyle } from "./theme-style.ts";
