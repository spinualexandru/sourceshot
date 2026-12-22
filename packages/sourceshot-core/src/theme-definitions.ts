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
  "--glass-pane-brightness": "1.14",
  "--code-container-border": "#f0f6f0",
  "--code-container-bg": "#edf3ed",
  "--code-container-fill-start": "56%",
  "--code-container-fill-mid": "42%",
  "--code-container-top-reflex": "26%",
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
  "--glass-pane-brightness": "0.68",
  "--code-container-border": "#3d403d",
  "--code-container-bg": "#171a18",
  "--code-container-fill-start": "56%",
  "--code-container-fill-mid": "38%",
  "--code-container-top-reflex": "18%",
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
  "--glass-pane-brightness": "1.14",
  "--code-container-border": "#fff8f5",
  "--code-container-bg": "#fff8f5",
  "--code-container-fill-start": "56%",
  "--code-container-fill-mid": "42%",
  "--code-container-top-reflex": "26%",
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
  "--glass-pane-brightness": "1.14",
  "--code-container-border": "#e8f6f7",
  "--code-container-bg": "#e8f6f7",
  "--code-container-fill-start": "56%",
  "--code-container-fill-mid": "42%",
  "--code-container-top-reflex": "26%",
} as const satisfies ThemeCssVariables;

/**
 * Fills in the variables that follow from a handful of colours. `glows` are the four backdrop
 * colours; the card's glass treatment only differs between light and dark themes.
 */
function createThemeVariables({
  accent,
  appearance,
  bg,
  border,
  card,
  density,
  glass,
  glassDark,
  glassLight,
  glows: [warm, rose, violet, light],
  text,
  textStrong,
}: {
  accent: string;
  appearance: "light" | "dark";
  bg: string;
  border: string;
  card: string;
  /** How much of the card colour covers the backdrop at the lit corner and the far one. */
  density?: readonly [near: number, far: number];
  glass: string;
  glassDark: string;
  glassLight: string;
  glows: readonly [warm: string, rose: string, violet: string, light: string];
  text: string;
  textStrong: string;
}): ThemeCssVariables {
  const rgba = (hex: string, alpha: number) => {
    const [r, g, b] = [1, 3, 5].map((start) => Number.parseInt(hex.slice(start, start + 2), 16));
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  };
  const base = appearance === "dark" ? monoDarkVariables : peachVariables;

  return {
    ...base,
    "--text": text,
    "--text-h": textStrong,
    "--bg": bg,
    "--bg-glow-warm": warm,
    "--bg-glow-rose": rose,
    "--bg-glow-violet": violet,
    "--bg-glow-light": light,
    "--border": border,
    "--code-bg": card,
    "--accent": accent,
    "--accent-bg": rgba(accent, 0.1),
    "--accent-border": rgba(accent, 0.46),
    "--social-bg": rgba(bg, 0.6),
    "--shadow": `${rgba(glassDark, appearance === "dark" ? 0.52 : 0.18)} 0 16px 34px -8px, ${rgba(glassDark, appearance === "dark" ? 0.34 : 0.1)} 0 6px 12px -4px`,
    "--brand-title": textStrong,
    "--glass": glass,
    "--glass-light": glassLight,
    "--glass-dark": glassDark,
    "--glass-saturation": "160%",
    "--code-container-border": card,
    "--code-container-bg": card,
    ...(density && {
      "--code-container-fill-start": `${density[0]}%`,
      "--code-container-fill-mid": `${density[1]}%`,
    }),
  };
}

const midnightVariables = createThemeVariables({
  appearance: "dark",
  text: "#c3cbec",
  textStrong: "#eef1ff",
  bg: "#111634",
  glows: ["#5b6cf0", "#3a2a82", "#070a1c", "#2f55b8"],
  border: "#313a6b",
  card: "#0f1330",
  accent: "#8fa6ff",
  glass: "#252d5e",
  glassLight: "#c9d4ff",
  glassDark: "#02030c",
});

const emberVariables = createThemeVariables({
  appearance: "dark",
  text: "#ead3c6",
  textStrong: "#fff6f0",
  bg: "#1f1311",
  glows: ["#ff7a2f", "#a3231f", "#0c0605", "#5c2a18"],
  border: "#54312a",
  card: "#170d0b",
  accent: "#ff8a4c",
  glass: "#3a201b",
  glassLight: "#ffdcc4",
  glassDark: "#060201",
});

const forestVariables = createThemeVariables({
  appearance: "dark",
  text: "#cdddc8",
  textStrong: "#f3fbef",
  bg: "#17261c",
  glows: ["#a7c957", "#2f6b45", "#08100b", "#4f7a4a"],
  border: "#36523d",
  card: "#101b14",
  accent: "#a7d676",
  glass: "#27402e",
  glassLight: "#e2f5d5",
  glassDark: "#030805",
});

const sunsetVariables = createThemeVariables({
  appearance: "dark",
  text: "#f6d9d5",
  textStrong: "#fff8f4",
  bg: "#7a2a5c",
  glows: ["#ffb347", "#f4556a", "#3b1760", "#ff8a5c"],
  border: "#8d4a75",
  card: "#2b1034",
  // The hottest backdrop of all: a denser pane keeps orange from muddying the plum.
  density: [62, 48],
  accent: "#ffb36b",
  glass: "#5a2350",
  glassLight: "#ffe0cc",
  glassDark: "#14041c",
});

const lavenderVariables = createThemeVariables({
  appearance: "light",
  text: "#584a7c",
  textStrong: "#2c2150",
  bg: "#e9e3fb",
  glows: ["#d7c2ff", "#a78bfa", "#7c6bd6", "#fbf9ff"],
  border: "#cbbdf0",
  card: "#f7f4ff",
  accent: "#6d4fd1",
  glass: "#d9cdf8",
  glassLight: "#fdfcff",
  glassDark: "#35266b",
});

// Catppuccin Mocha, from the palette at https://github.com/catppuccin/palette (MIT).
const catppuccinMochaVariables = createThemeVariables({
  appearance: "dark",
  text: "#bac2de",
  textStrong: "#cdd6f4",
  bg: "#1e1e2e",
  glows: ["#cba6f7", "#45475a", "#11111b", "#89b4fa"],
  border: "#45475a",
  card: "#1e1e2e",
  // Catppuccin's own code colours stay as published, so the pane carries their contrast.
  density: [84, 78],
  accent: "#cba6f7",
  glass: "#313244",
  glassLight: "#cdd6f4",
  glassDark: "#11111b",
});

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

/**
 * Builds a palette from a theme's code colours.
 *
 * Every colour is legible on the glass as rendered, not just on the flat card colour:
 * `readability.test.ts` in @sourceshot/render holds them to that. Only keywords are bold, so
 * the structure of the code stands out and hue alone tells the other roles apart.
 */
function createSyntaxPalette({
  background,
  comment,
  foreground,
  functionName,
  keyword,
  literal,
  name,
  property,
  punctuation,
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
  property: string;
  punctuation: string;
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
      property: style(property),
      attribute: style(property),
      heading: style(foreground, "bold"),
      comment: style(comment, "italic"),
      keyword: style(keyword, "bold"),
      tag: style(keyword, "bold"),
      deleted: style(keyword),
      operator: style(punctuation),
      punctuation: style(punctuation),
      type: style(typeName),
      function: style(functionName),
      string: style(string),
      regex: style(string),
      entity: style(literal),
      inserted: style(string),
      number: style(literal),
      boolean: style(literal),
      null: style(literal),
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
      foreground: "#222824",
      property: "#3a4a54",
      punctuation: "#4a564f",
      comment: "#4e5651",
      keyword: "#014933",
      typeName: "#205e47",
      functionName: "#14597a",
      string: "#415b15",
      literal: "#824103",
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
      foreground: "#ebf4ef",
      property: "#cadee9",
      punctuation: "#bccac1",
      comment: "#bdc7c1",
      keyword: "#caf3e0",
      typeName: "#97dfc8",
      functionName: "#97cfeb",
      string: "#b1d18a",
      literal: "#f1bc7e",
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
      foreground: "#3a1d1a",
      property: "#5a3346",
      punctuation: "#6f3d37",
      comment: "#66433e",
      keyword: "#980220",
      typeName: "#6f3e03",
      functionName: "#8d0e5d",
      string: "#02553f",
      literal: "#672f8a",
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
      foreground: "#132741",
      property: "#243d5c",
      punctuation: "#244876",
      comment: "#324a69",
      keyword: "#4d2da5",
      typeName: "#004e5a",
      functionName: "#024789",
      string: "#015136",
      literal: "#900d2a",
    }),
  },
  {
    value: "midnight",
    label: "Midnight",
    appearance: "dark",
    variables: midnightVariables,
    syntax: createSyntaxPalette({
      name: "sourceshot-midnight",
      background: midnightVariables["--code-bg"],
      foreground: "#eceffe",
      property: "#c8dcfe",
      punctuation: "#a8afd0",
      comment: "#a4aac0",
      keyword: "#c48cff",
      typeName: "#6de0fb",
      functionName: "#9bbeff",
      string: "#75dbb6",
      literal: "#e8a869",
    }),
  },
  {
    value: "forest",
    label: "Forest",
    appearance: "dark",
    variables: forestVariables,
    syntax: createSyntaxPalette({
      name: "sourceshot-forest",
      background: forestVariables["--code-bg"],
      foreground: "#e9f4e6",
      property: "#e3dcb8",
      punctuation: "#a7b9a3",
      comment: "#a9b5a7",
      keyword: "#89c450",
      typeName: "#7ce3d3",
      functionName: "#d2be5d",
      string: "#fab36d",
      literal: "#ff9895",
    }),
  },
  {
    value: "ember",
    label: "Ember",
    appearance: "dark",
    variables: emberVariables,
    syntax: createSyntaxPalette({
      name: "sourceshot-ember",
      background: emberVariables["--code-bg"],
      foreground: "#feece4",
      property: "#f4d4bb",
      punctuation: "#c5ab9f",
      comment: "#b9a69e",
      keyword: "#ff7f73",
      typeName: "#eccb61",
      functionName: "#ffa659",
      string: "#aed09c",
      literal: "#f594c3",
    }),
  },
  {
    value: "sunset",
    label: "Sunset",
    appearance: "dark",
    variables: sunsetVariables,
    syntax: createSyntaxPalette({
      name: "sourceshot-sunset",
      background: sunsetVariables["--code-bg"],
      foreground: "#feeaf4",
      property: "#fdd0b6",
      punctuation: "#cdacbe",
      comment: "#c4adb9",
      keyword: "#fe97b0",
      typeName: "#efca61",
      functionName: "#ffa56d",
      string: "#7dd9ba",
      literal: "#d1a3f3",
    }),
  },
  {
    value: "lavender",
    label: "Lavender",
    appearance: "light",
    variables: lavenderVariables,
    syntax: createSyntaxPalette({
      name: "sourceshot-lavender",
      background: lavenderVariables["--code-bg"],
      foreground: "#26223d",
      property: "#344466",
      punctuation: "#51497a",
      comment: "#524d6f",
      keyword: "#6b2ab2",
      typeName: "#04586b",
      functionName: "#224aa9",
      string: "#025c3b",
      literal: "#981064",
    }),
  },
  {
    value: "catppuccin-mocha",
    label: "Catppuccin Mocha",
    appearance: "dark",
    variables: catppuccinMochaVariables,
    syntax: createSyntaxPalette({
      name: "sourceshot-catppuccin-mocha",
      background: catppuccinMochaVariables["--code-bg"],
      foreground: "#cdd6f4",
      property: "#b4befe",
      punctuation: "#9399b2",
      comment: "#9399b2",
      keyword: "#cba6f7",
      typeName: "#f9e2af",
      functionName: "#89b4fa",
      string: "#a6e3a1",
      literal: "#fab387",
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
