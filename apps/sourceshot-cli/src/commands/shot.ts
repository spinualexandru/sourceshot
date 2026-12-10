import { writeFile } from "node:fs/promises";
import type { AppTheme, CodeLanguage } from "@sourceshot/core";
import { inferLanguage } from "../input/infer-language.ts";
import { readSource } from "../input/read-source.ts";
import { copyPngToClipboard } from "../output/clipboard.ts";
import { resolveOutputPath, writePng, writePngToStdout } from "../output/write-output.ts";
import { renderSnapshot } from "../render/render-snapshot.ts";

/** Options as Commander delivers them: parsed, range-checked and free of conflicts. */
export type ShotOptions = {
  output?: string;
  stdout?: boolean;
  copy?: boolean;
  theme: AppTheme;
  lang: CodeLanguage;
  scale?: number;
  viewport: number;
  /** Card width ceiling in pixels; `undefined` is `--max-width none`. */
  maxWidth?: number;
  grain: number;
  debugSvg?: string;
};

export async function runShot(file: string | undefined, options: ShotOptions) {
  const { code, file: sourceFile } = await readSource(file);

  const { png, svg, width, height } = await renderSnapshot({
    code,
    language: inferLanguage(options.lang, sourceFile),
    theme: options.theme,
    viewport: options.viewport,
    maxCardWidth: options.maxWidth,
    grainStrength: options.grain,
    scale: options.scale,
  });

  if (options.debugSvg) {
    await writeFile(options.debugSvg, svg);
  }

  if (options.stdout) {
    await writePngToStdout(png);
    return;
  }

  const path = resolveOutputPath(options.output, sourceFile);
  await writePng(path, png);
  console.error(`Wrote ${path} (${width}x${height})`);

  if (options.copy) {
    await copyPngToClipboard(png);
    console.error("Copied to clipboard.");
  }
}
