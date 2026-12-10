import { type CodeLanguage, type SyntaxLanguage } from "./code-options.ts";

const htmlDocumentPattern = /^<!doctype\s+html\b/i;
const markupTagPattern = /(?:^|[\s>])<\/?[a-z][\w:-]*(?:\s[^<>]*|\/?)>/i;
const jsxSignalPatterns = [
  /\b(?:className|on[A-Z]\w*|use[A-Z]\w*)=/,
  /<[A-Z][\w.]*[\s>/]/,
  /<[^>]+>[\s\S]*\{[\s\S]*\}[\s\S]*<\/[^>]+>/,
];
const jsxElementPattern = /<[A-Z_a-z][\w.:-]*(?:\s[^>]*)?>[\s\S]*<\/[A-Z_a-z][\w.:-]*>/;

const markdownFencePattern = /```[\s\S]*```/;
const markdownLinePattern = /^(?:#|\s*[-*]\s|\s*\d+\.\s|>|\|)/m;

/**
 * Lines only Python writes this way. `import` must name bare modules (`import os.path as p`,
 * `import a, b`); JavaScript's `import x from "y"` and `import type { T }` do not qualify.
 */
const pythonStructurePatterns = [
  /^\s*def\s+\w+\s*\(/m,
  /^\s*class\s+\w+\s*[:(]/m,
  /^\s*from\s+\.*\w[\w.]*\s+import\s+/m,
  /^\s*import\s+[\w.]+(?:\s+as\s+\w+)?(?:\s*,\s*[\w.]+(?:\s+as\s+\w+)?)*\s*(?:#.*)?$/m,
];
const pythonStatementPatterns = [
  /\bprint\s*\(/,
  /^\s*(?:if|for|while|with|try|except|elif)\b.*:\s*$/m,
];

const goPatterns = [/\bpackage\s+main\b/, /\bfunc\s+\w+\s*\(/];
const rustPattern = /\bfn\s+\w+\s*\(|\blet\s+mut\b|\bimpl\s+\w+|\btrait\s+\w+|println!\s*\(/;

const cssPatterns = [
  /(?:^|[{};])\s*(?:[.#][\w-]+|\w[\w-]*|\*)[\w\s.#:[\],>+~-]*\{\s*[\w-]+\s*:/,
  /@(?:media|supports|container|keyframes)\b/,
];
const javascriptPattern = /\b(?:const|let|var|function|import|export|class)\b/;

const strongTypeScriptPatterns = [
  /\b(?:interface|type|enum)\s+\w+/,
  /\bimport\s+type\b/,
  /\b(?:as\s+const|satisfies\s+\w)/,
];
const typeAnnotationPattern = /:\s*[A-Z_a-z][\w<>{}[\], |]*(?:[,)=;]|=>)/;

const matchesAny = (patterns: readonly RegExp[], code: string) =>
  patterns.some((pattern) => pattern.test(code));

function parsesAsJson(code: string) {
  if (!/^[{[]/.test(code)) {
    return false;
  }

  try {
    JSON.parse(code);
    return true;
  } catch {
    return false;
  }
}

export function detectCodeLanguage(source: string): SyntaxLanguage {
  const code = source.trim();
  if (!code) return "typescript";
  if (parsesAsJson(code)) return "json";

  const strongTypeScript = matchesAny(strongTypeScriptPatterns, code);
  const typeScript = strongTypeScript || typeAnnotationPattern.test(code);
  if (htmlDocumentPattern.test(code) || markupTagPattern.test(code)) {
    if (!matchesAny(jsxSignalPatterns, code)) return "html";
    return typeScript ? "tsx" : "jsx";
  }

  // Python declarations outweigh a leading "# comment", but can also occur inside a fence.
  if (markdownFencePattern.test(code)) return "markdown";
  if (matchesAny(pythonStructurePatterns, code)) return "python";
  if (markdownLinePattern.test(code)) return "markdown";
  if (matchesAny(goPatterns, code)) return "go";
  if (rustPattern.test(code)) return "rust";
  if (matchesAny(pythonStatementPatterns, code)) return "python";

  // A property like `color: red;` also matches the weaker type-annotation heuristic.
  if (strongTypeScript) return "typescript";
  if (matchesAny(cssPatterns, code)) return "css";
  if (jsxElementPattern.test(code)) return typeScript ? "tsx" : "jsx";
  if (typeScript) return "typescript";
  if (javascriptPattern.test(code)) return "javascript";
  return "typescript";
}

export function resolveCodeLanguage(code: string, language: CodeLanguage): SyntaxLanguage {
  return language === "auto" ? detectCodeLanguage(code) : language;
}
