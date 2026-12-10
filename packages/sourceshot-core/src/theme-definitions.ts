const monoVariables = {
  "--text": "#4f554f",
  "--text-h": "#222323",
  "--bg": "#f0f6f0",
  "--bg-glow-warm": "#f8fff8",
  "--bg-glow-rose": "#dbe2db",
  "--bg-glow-violet": "#626862",
  "--bg-glow-light": "#ffffff",
  "--bg-noise-opacity": "0.44",
  "--border": "#cdd6cd",
  "--code-bg": "#eef4ee",
  "--accent": "#222323",
  "--accent-bg": "rgba(34, 35, 35, 0.08)",
  "--accent-border": "rgba(34, 35, 35, 0.46)",
  "--social-bg": "rgba(240, 246, 240, 0.58)",
  "--shadow": "rgba(34, 35, 35, 0.16) 0 14px 28px -8px, rgba(34, 35, 35, 0.08) 0 6px 12px -4px",
  "--brand-title": "#222323",
  "--glass": "#f0f6f0",
  "--glass-light": "#ffffff",
  "--glass-dark": "#222323",
  "--glass-reflex-dark": "1.18",
  "--glass-reflex-light": "0.82",
  "--glass-saturation": "0%",
  "--code-container-border": "#f0f6f0",
  "--code-container-bg": "#edf3ed",
  "--code-container-fill-start": "50%",
  "--code-container-fill-mid": "18%",
  "--code-container-shine": "34%",
  "--code-container-top-reflex": "40%",
  "--code-container-border-start": "84%",
  "--code-container-border-end": "70%",
  "--code-container-overlay-opacity": "0.5",
} as const;

type ThemeCssVariableName = keyof typeof monoVariables;
export type ThemeCssVariables = Readonly<Record<ThemeCssVariableName, string>>;

const monoDarkVariables = {
  "--text": "#d7ded7",
  "--text-h": "#f0f6f0",
  "--bg": "#222323",
  "--bg-glow-warm": "#f0f6f0",
  "--bg-glow-rose": "#3d403d",
  "--bg-glow-violet": "#111212",
  "--bg-glow-light": "#697069",
  "--bg-noise-opacity": "0.36",
  "--border": "#444944",
  "--code-bg": "#1f2020",
  "--accent": "#f0f6f0",
  "--accent-bg": "rgba(240, 246, 240, 0.1)",
  "--accent-border": "rgba(240, 246, 240, 0.48)",
  "--social-bg": "rgba(34, 35, 35, 0.58)",
  "--shadow": "rgba(0, 0, 0, 0.52) 0 16px 34px -8px, rgba(0, 0, 0, 0.34) 0 6px 12px -4px",
  "--brand-title": "#f7fff7",
  "--glass": "#303431",
  "--glass-light": "#f0f6f0",
  "--glass-dark": "#000000",
  "--glass-reflex-dark": "1.9",
  "--glass-reflex-light": "0.34",
  "--glass-saturation": "0%",
  "--code-container-border": "#3d403d",
  "--code-container-bg": "#171a18",
  "--code-container-fill-start": "78%",
  "--code-container-fill-mid": "44%",
  "--code-container-shine": "12%",
  "--code-container-top-reflex": "18%",
  "--code-container-border-start": "58%",
  "--code-container-border-end": "44%",
  "--code-container-overlay-opacity": "0.48",
} as const satisfies ThemeCssVariables;

const peachVariables = {
  "--text": "#7a403b",
  "--text-h": "#4f2527",
  "--bg": "#f5ebe7",
  "--bg-glow-warm": "#ffd4c5",
  "--bg-glow-rose": "#fb6838",
  "--bg-glow-violet": "#b94743",
  "--bg-glow-light": "#fffaf8",
  "--bg-noise-opacity": "0.46",
  "--border": "#edc6be",
  "--code-bg": "#fff8f5",
  "--accent": "#b94743",
  "--accent-bg": "rgba(185, 71, 67, 0.1)",
  "--accent-border": "rgba(185, 71, 67, 0.44)",
  "--social-bg": "rgba(255, 248, 245, 0.62)",
  "--shadow": "rgba(79, 37, 39, 0.18) 0 16px 34px -8px, rgba(122, 64, 59, 0.1) 0 6px 12px -4px",
  "--brand-title": "#4f2527",
  "--glass": "#f7cfc5",
  "--glass-light": "#fffaf8",
  "--glass-dark": "#6a292c",
  "--glass-reflex-dark": "1.28",
  "--glass-reflex-light": "0.88",
  "--glass-saturation": "172%",
  "--code-container-border": "#fff8f5",
  "--code-container-bg": "#fff8f5",
  "--code-container-fill-start": "54%",
  "--code-container-fill-mid": "24%",
  "--code-container-shine": "42%",
  "--code-container-top-reflex": "44%",
  "--code-container-border-start": "92%",
  "--code-container-border-end": "82%",
  "--code-container-overlay-opacity": "0.58",
} as const satisfies ThemeCssVariables;

const oceanVariables = {
  "--text": "#315176",
  "--text-h": "#142b57",
  "--bg": "#d2ebed",
  "--bg-glow-warm": "#8ac8dd",
  "--bg-glow-rose": "#4196c3",
  "--bg-glow-violet": "#3d5c9c",
  "--bg-glow-light": "#f3feff",
  "--bg-noise-opacity": "0.48",
  "--border": "#9fcbd7",
  "--code-bg": "#e8f6f7",
  "--accent": "#3d5c9c",
  "--accent-bg": "rgba(61, 92, 156, 0.1)",
  "--accent-border": "rgba(61, 92, 156, 0.44)",
  "--social-bg": "rgba(232, 246, 247, 0.62)",
  "--shadow": "rgba(20, 43, 87, 0.18) 0 16px 34px -8px, rgba(49, 81, 118, 0.1) 0 6px 12px -4px",
  "--brand-title": "#142b57",
  "--glass": "#b7dce3",
  "--glass-light": "#f3feff",
  "--glass-dark": "#142b57",
  "--glass-reflex-dark": "1.3",
  "--glass-reflex-light": "0.9",
  "--glass-saturation": "164%",
  "--code-container-border": "#e8f6f7",
  "--code-container-bg": "#e8f6f7",
  "--code-container-fill-start": "54%",
  "--code-container-fill-mid": "24%",
  "--code-container-shine": "42%",
  "--code-container-top-reflex": "44%",
  "--code-container-border-start": "92%",
  "--code-container-border-end": "82%",
  "--code-container-overlay-opacity": "0.58",
} as const satisfies ThemeCssVariables;

/** SourceShot's own token categories. `code-highlight.ts` maps the highlighter's scopes onto them. */
export type CodeTokenType =
  | "text"
  | "variable"
  | "property"
  | "attribute"
  | "heading"
  | "comment"
  | "keyword"
  | "tag"
  | "deleted"
  | "operator"
  | "punctuation"
  | "type"
  | "function"
  | "string"
  | "regex"
  | "entity"
  | "inserted"
  | "number"
  | "boolean"
  | "null";

export type CodeTokenStyle = { color: string; bold: boolean; italic: boolean };

/** The colours Highlights paints code with. `code-highlight.ts` turns it into a Zed theme. */
export type SyntaxPalette = {
  /** Highlights theme name. */
  name: string;
  foreground: string;
  background: string;
  tokens: Readonly<Record<CodeTokenType, CodeTokenStyle>>;
};

export type ThemeAppearance = "light" | "dark";

/** Everything one public theme ID controls, for the website and the CLI alike. */
export type ThemeDefinition = {
  /**
   * Public ID. Shared `#theme=` links, the stored website preference and the CLI's
   * `--theme` all use it, so never rename one.
   */
  value: string;
  label: string;
  /** Drives `color-scheme` on the page. */
  appearance: ThemeAppearance;
  /** Page and card palette, applied as CSS custom properties. */
  variables: ThemeCssVariables;
  syntax: SyntaxPalette;
};

function createSyntaxPalette({
  background,
  comment,
  foreground,
  functionName,
  keyword,
  literal,
  name,
  string,
  typeName,
}: {
  background: string;
  comment: string;
  foreground: string;
  functionName: string;
  keyword: string;
  literal: string;
  name: string;
  string: string;
  typeName: string;
}): SyntaxPalette {
  const style = (color: string, fontStyle: "bold" | "italic" | "" = "") => ({
    color,
    bold: fontStyle === "bold",
    italic: fontStyle === "italic",
  });

  return {
    name,
    foreground,
    background,
    tokens: {
      text: style(foreground),
      variable: style(foreground),
      property: style(foreground),
      attribute: style(foreground),
      heading: style(foreground, "bold"),
      comment: style(comment, "italic"),
      keyword: style(keyword, "bold"),
      tag: style(keyword, "bold"),
      deleted: style(keyword),
      operator: style(comment),
      punctuation: style(comment),
      type: style(typeName, "bold"),
      function: style(functionName, "bold"),
      string: style(string),
      regex: style(string),
      entity: style(string),
      inserted: style(string),
      number: style(literal, "bold"),
      boolean: style(literal, "bold"),
      null: style(literal, "bold"),
    },
  };
}

/** The theme registry: one entry per public theme ID, in menu order. */
export const themeOptions = [
  {
    value: "mono",
    label: "Mono",
    appearance: "light",
    variables: monoVariables,
    syntax: createSyntaxPalette({
      name: "sourceshot-mono",
      background: monoVariables["--bg"],
      foreground: "#252a27",
      comment: "#68736c",
      keyword: "#62486d",
      typeName: "#356455",
      functionName: "#3d5f83",
      string: "#8a5038",
      literal: "#705e20",
    }),
  },
  {
    value: "mono-dark",
    label: "Mono Dark",
    appearance: "dark",
    variables: monoDarkVariables,
    syntax: createSyntaxPalette({
      name: "sourceshot-mono-dark",
      background: monoDarkVariables["--bg"],
      foreground: "#f1f5f1",
      comment: "#bec8c0",
      keyword: "#efb6db",
      typeName: "#9bd6c1",
      functionName: "#abc7ed",
      string: "#eebc96",
      literal: "#ddd092",
    }),
  },
  {
    value: "peach",
    label: "Peach",
    appearance: "light",
    variables: peachVariables,
    syntax: createSyntaxPalette({
      name: "sourceshot-peach",
      background: peachVariables["--code-bg"],
      foreground: "#562e30",
      comment: "#8c5e58",
      keyword: "#a23938",
      typeName: "#8e3d58",
      functionName: "#b94743",
      string: "#a94724",
      literal: "#87510e",
    }),
  },
  {
    value: "ocean",
    label: "Ocean",
    appearance: "light",
    variables: oceanVariables,
    syntax: createSyntaxPalette({
      name: "sourceshot-ocean",
      background: oceanVariables["--code-bg"],
      foreground: "#1b365e",
      comment: "#587791",
      keyword: "#3d5c9c",
      typeName: "#246d94",
      functionName: "#3155a0",
      string: "#176983",
      literal: "#80518f",
    }),
  },
] as const satisfies readonly ThemeDefinition[];

export type ThemeOption = (typeof themeOptions)[number];
export type AppTheme = ThemeOption["value"];

export const defaultTheme = "mono" satisfies AppTheme;

export const themeCssVariableNames = Object.keys(monoVariables) as readonly ThemeCssVariableName[];

export function isAppTheme(value: string | null): value is AppTheme {
  return themeOptions.some((theme) => theme.value === value);
}

/** The single lookup from a theme ID to its definition. */
export function getTheme(theme: AppTheme): ThemeDefinition {
  return (
    themeOptions.find((option) => option.value === theme) ??
    themeOptions.find((option) => option.value === defaultTheme) ??
    themeOptions[0]
  );
}
