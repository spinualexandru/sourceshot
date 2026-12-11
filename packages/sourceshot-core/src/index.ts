export {
  type CodeLanguage,
  type LanguageOption,
  type SyntaxLanguage,
  isCodeLanguage,
  languageOptions,
  syntaxLanguageOptions,
} from "./code-options.ts";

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
