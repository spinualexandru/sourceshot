export {
  type CodeLanguage,
  type LanguageOption,
  type SyntaxLanguage,
  isCodeLanguage,
  languageOptions,
  syntaxLanguageOptions,
} from "./code-options.ts";

export {
  type Backdrop,
  type BackdropFold,
  type BackdropGradients,
  type BackdropStop,
  createBackdropGrid,
  getBackdrop,
  getBackdropCss,
  getBackdropGradients,
} from "./backdrop.ts";

export { type Rgba, parseColor } from "./color.ts";
export { type ColorGrid, createGrid, gridStep } from "./color-grid.ts";
export {
  type GlassInput,
  type GlassPainter,
  createGlassPainter,
  paneInset,
  paneShade,
  renderGlassPixels,
} from "./glass.ts";
export {
  type GradientStop,
  type LinearGradientSpec,
  type RadialGradientSpec,
  blendOverOpaque,
  evalLinearGradient,
  evalRadialGradient,
  makeLinearGradient,
  makeStop,
} from "./gradient.ts";

export { detectCodeLanguage, resolveCodeLanguage } from "./language-detection.ts";

export {
  type AppTheme,
  type CodeTokenStyle,
  type CodeTokenType,
  type SyntaxPalette,
  type ThemeAppearance,
  type ThemeCssVariables,
  type ThemeDefinition,
  type ThemeOption,
  defaultTheme,
  getTheme,
  isAppTheme,
  themeCssVariableNames,
  themeOptions,
} from "./theme-definitions.ts";

export {
  type ThemedToken,
  type TokensResult,
  renderCodeHtml,
  renderCodeTokens,
  warmupHighlighter,
} from "./code-highlight.ts";

export {
  cardBorderRadius,
  cardBorderWidth,
  cardPadding,
  codeLineHeight,
  codeTabSize,
  editorFontSize,
  editorLineHeight,
  editorPadding,
  getSnapshotPadding,
  getSnapshotPixelRatio,
  maxCardWidth,
  maxSnapshotWidth,
  minCardWidth,
  minSnapshotHeight,
  minSnapshotWidth,
} from "./snapshot-metrics.ts";
