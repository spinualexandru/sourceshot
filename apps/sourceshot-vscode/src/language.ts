import { type CodeLanguage, isCodeLanguage } from "@sourceshot/core";
import { inferLanguage } from "@sourceshot/render";

/**
 * Maps VS Code's built-in `TextDocument.languageId` identifiers that differ from
 * SourceShot / Highlights language names.
 */
const vscodeLanguageIdMap: Readonly<Record<string, CodeLanguage>> = {
  bat: "batch",
  "c++": "cpp",
  "cuda-cpp": "cuda",
  dockercompose: "yaml",
  gitcommit: "diff",
  "git-commit": "diff",
  "git-rebase": "diff",
  ignore: "plaintext",
  javascriptreact: "jsx",
  json5: "json5",
  jsonl: "jsonl",
  log: "plaintext",
  "objective-c": "objc",
  "objective-cpp": "objc",
  perl6: "perl",
  proto: "protobuf",
  proto3: "protobuf",
  razor: "html",
  restructuredtext: "plaintext",
  scminput: "plaintext",
  shaderlab: "hlsl",
  shellscript: "shell",
  terraform: "hcl",
  tex: "latex",
  typescriptreact: "tsx",
  xsl: "xml",
};

/**
 * Resolves the best SourceShot language from a VS Code language ID and/or file path.
 *
 * When VS Code reports `plaintext` (common for languages without a grammar extension
 * installed, e.g. Zig or Gleam), filename inference runs first so SourceShot still
 * highlights them accurately.
 */
export function resolveEditorLanguage(
  vscodeLanguageId: string | undefined,
  filePath: string | undefined,
): CodeLanguage {
  const fromPath = inferLanguage("auto", filePath);

  if (vscodeLanguageId) {
    const normalized = vscodeLanguageId.toLowerCase();

    if (normalized === "plaintext") {
      return fromPath !== "auto" ? fromPath : "auto";
    }

    const mapped = vscodeLanguageIdMap[normalized];
    if (mapped) {
      return mapped;
    }

    if (isCodeLanguage(normalized) && normalized !== "auto") {
      return normalized;
    }
  }

  return fromPath;
}
