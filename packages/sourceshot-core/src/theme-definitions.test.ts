import { describe, expect, it } from "vite-plus/test";
import {
  defaultTheme,
  getTheme,
  isAppTheme,
  themeCssVariableNames,
  themeOptions,
} from "./theme-definitions.ts";

describe("theme registry", () => {
  it("keeps the public theme IDs, in menu order", () => {
    // Shared links, stored preferences and `--theme` depend on these never changing.
    expect(themeOptions.map((theme) => theme.value)).toEqual([
      "mono",
      "mono-dark",
      "peach",
      "ocean",
      "midnight",
      "forest",
      "ember",
      "sunset",
      "lavender",
      "catppuccin-mocha",
    ]);
  });

  it("defaults to Mono", () => {
    expect(defaultTheme).toBe("mono");
    expect(getTheme(defaultTheme).label).toBe("Mono");
  });

  it.each(themeOptions)("defines every page variable for $value", ({ variables }) => {
    expect(Object.keys(variables)).toEqual(themeCssVariableNames);
  });

  it.each(themeOptions)("gives $value a syntax palette matching its appearance", (theme) => {
    expect(getTheme(theme.value)).toBe(theme);
    expect(theme.syntax.name).toBe(`sourceshot-${theme.value}`);
    expect(theme.syntax.foreground).toMatch(/^#[\da-f]{6}$/);
    expect(theme.syntax.tokens.keyword).toMatchObject({ bold: true });
    expect(["light", "dark"]).toContain(theme.appearance);
  });

  it("keeps the code backgrounds the renderers paint", () => {
    expect(themeOptions.map(({ syntax }) => syntax.background)).toEqual([
      "#f0f6f0",
      "#222323",
      "#fff8f5",
      "#e8f6f7",
      "#0f1330",
      "#101b14",
      "#170d0b",
      "#24102a",
      "#f7f4ff",
      "#1e1e2e",
    ]);
  });

  it("recognises only registered IDs", () => {
    expect(isAppTheme("ocean")).toBe(true);
    expect(isAppTheme("sourceshot-ocean")).toBe(false);
    expect(isAppTheme(null)).toBe(false);
  });
});
