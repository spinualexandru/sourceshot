import * as vscode from "vscode";
import { type AppTheme, defaultTheme, isAppTheme } from "@sourceshot/core";
import { defaultGrainStrength } from "@sourceshot/render";

export type ShutterEffectMode = "flash" | "none";

export type ExtensionSettings = {
  theme: AppTheme;
  shutterEffect: ShutterEffectMode;
  dedentSelection: boolean;
  scale: number | undefined;
  viewport: number;
  maxCardWidth: number | undefined;
  grainStrength: number;
};

function resolveShutterEffectMode(value: string): ShutterEffectMode {
  return value === "none" ? "none" : "flash";
}

export function resolveThemeSetting(
  configuredTheme: string,
  colorThemeKind: vscode.ColorThemeKind,
): AppTheme {
  if (configuredTheme === "auto") {
    return colorThemeKind === vscode.ColorThemeKind.Dark ||
      colorThemeKind === vscode.ColorThemeKind.HighContrast
      ? "mono-dark"
      : "mono";
  }

  return isAppTheme(configuredTheme) ? configuredTheme : defaultTheme;
}

function clampNumber(value: unknown, min: number, max: number, fallback: number): number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return fallback;
  }

  return Math.max(min, Math.min(max, value));
}

export function getExtensionSettings(): ExtensionSettings {
  const config = vscode.workspace.getConfiguration("sourceshot");
  const configuredTheme = config.get<string>("theme", "auto");
  const configuredShutter = config.get<string>("shutterEffect", "flash");
  const rawScale = config.get<number | null>("scale", null);
  const rawMaxWidth = config.get<number | null>("maxWidth", null);

  return {
    theme: resolveThemeSetting(configuredTheme, vscode.window.activeColorTheme.kind),
    shutterEffect: resolveShutterEffectMode(configuredShutter),
    dedentSelection: config.get<boolean>("dedentSelection", true),
    scale:
      typeof rawScale === "number" && Number.isFinite(rawScale)
        ? Math.max(0.5, Math.min(4, rawScale))
        : undefined,
    viewport: Math.round(clampNumber(config.get<number>("viewport", 1280), 320, 8192, 1280)),
    maxCardWidth:
      typeof rawMaxWidth === "number" && Number.isFinite(rawMaxWidth)
        ? Math.round(Math.max(320, Math.min(8192, rawMaxWidth)))
        : undefined,
    grainStrength: clampNumber(
      config.get<number>("grain", defaultGrainStrength),
      0,
      1,
      defaultGrainStrength,
    ),
  };
}
