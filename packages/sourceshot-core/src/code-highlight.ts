import type { Lang, Theme } from "@pierre/highlights";
import { type CodeLanguage, type SyntaxLanguage } from "./code-options.ts";
import { resolveCodeLanguage } from "./language-detection.ts";
import {
  type AppTheme,
  type CodeTokenType,
  type SyntaxPalette,
  type ThemeDefinition,
  getTheme,
} from "./theme-definitions.ts";

export type ThemedToken = {
  content: string;
  offset: number;
  color?: string;
  bold?: boolean;
  italic?: boolean;
};

export type TokensResult = { tokens: ThemedToken[][]; fg: string; bg: string };

/**
 * Highlights styles Zed scopes. A scope without an entry inherits from its parent
 * (`keyword.control` from `keyword`), so only roots and the children that land in a
 * different SourceShot category are listed.
 */
const scopeTokenTypes = {
  attribute: "attribute",
  boolean: "boolean",
  comment: "comment",
  constant: "null",
  constructor: "type",
  "diff.minus": "deleted",
  "diff.plus": "inserted",
  embedded: "text",
  emphasis: "text",
  "emphasis.strong": "heading",
  enum: "type",
  function: "function",
  hint: "comment",
  keyword: "keyword",
  // JSDoc tags stay part of their comment.
  "keyword.jsdoc": "comment",
  label: "variable",
  link_text: "string",
  link_uri: "entity",
  namespace: "type",
  number: "number",
  operator: "operator",
  predictive: "comment",
  preproc: "keyword",
  primary: "text",
  property: "property",
  punctuation: "punctuation",
  selector: "tag",
  string: "string",
  "string.escape": "entity",
  "string.regex": "regex",
  tag: "tag",
  text: "text",
  "text.literal": "string",
  title: "heading",
  type: "type",
  "type.jsdoc": "comment",
  variable: "variable",
  "variable.jsdoc": "comment",
  "variable.special": "keyword",
  variant: "null",
} as const satisfies Record<string, CodeTokenType>;

const highlightThemes = new Map<SyntaxPalette, Theme>();

/** Translates a SourceShot theme into the Zed-style theme Highlights consumes. */
function toHighlightTheme({ appearance, syntax }: ThemeDefinition): Theme {
  let highlightTheme = highlightThemes.get(syntax);

  if (!highlightTheme) {
    const scopes = Object.fromEntries(
      Object.entries(scopeTokenTypes).map(([scope, type]) => {
        const { bold, color, italic } = syntax.tokens[type];
        return [
          scope,
          { color, font_style: italic ? "italic" : "normal", font_weight: bold ? 700 : 400 },
        ];
      }),
    );

    highlightTheme = {
      name: syntax.name,
      appearance,
      style: {
        "editor.foreground": syntax.foreground,
        "editor.background": syntax.background,
        syntax: scopes,
      },
    };
    highlightThemes.set(syntax, highlightTheme);
  }

  return highlightTheme;
}

/** SourceShot's language values are all Highlights language names. */
function toHighlightLanguage(language: SyntaxLanguage): Lang {
  return language;
}

/** Highlights instantiates its WebAssembly on import, so the website loads it on first use. */
let highlightsPromise: Promise<typeof import("@pierre/highlights")> | undefined;

function getHighlights() {
  highlightsPromise ??= import("@pierre/highlights");
  return highlightsPromise;
}

/** Resolves the language and theme both renderers share, so their colours can never drift. */
async function prepareHighlight(code: string, language: CodeLanguage, theme: AppTheme) {
  // An empty editor still renders one line, keeping the card and caret the same height.
  const source = code || " ";
  const highlights = await getHighlights();
  const themeDefinition = getTheme(theme);
  const options = {
    lang: toHighlightLanguage(resolveCodeLanguage(source, language)),
    theme: toHighlightTheme(themeDefinition),
  };

  return { highlights, options, source, syntax: themeDefinition.syntax };
}

const htmlDecoder = new TextDecoder();

/**
 * Highlighted `<pre class="highlights">` markup, escaped and styled inline by Highlights.
 * Its root carries the theme background; the website paints that transparent.
 */
export async function renderCodeHtml(code: string, language: CodeLanguage, theme: AppTheme) {
  const { highlights, options, source } = await prepareHighlight(code, language, theme);

  // The bytes are a view into WebAssembly memory that the next call overwrites, so decode now.
  return htmlDecoder.decode(highlights.codeToHtml(source, options));
}

/**
 * Same highlighting as `renderCodeHtml`, but returns the token grid instead of
 * markup. Renderers without an inline formatting context (satori) need this.
 */
export async function renderCodeTokens(
  code: string,
  language: CodeLanguage,
  theme: AppTheme,
): Promise<TokensResult> {
  const { highlights, options, source, syntax } = await prepareHighlight(code, language, theme);
  const { tokens } = highlights.codeToTokens(source, options);

  return {
    tokens: tokens.map((line) =>
      line.map(({ color, content, fontStyle = 0, offset }): ThemedToken => ({
        content,
        offset,
        color,
        bold: (fontStyle & 2) !== 0,
        italic: (fontStyle & 1) !== 0,
      })),
    ),
    fg: syntax.foreground,
    bg: syntax.background,
  };
}
