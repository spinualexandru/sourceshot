import type { Highlighter } from "@pierre/highlights/core";
import type { SyntaxLanguage } from "./code-options.ts";

let highlightsPromise: Promise<Highlighter> | undefined;

export const getHighlights: (
  language?: SyntaxLanguage,
  source?: string,
) => Promise<Highlighter> = () => {
  highlightsPromise ??= import("@pierre/highlights");
  return highlightsPromise;
};
