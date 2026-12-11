import type { Highlighter, Language } from "@pierre/highlights/core";
import type { SyntaxLanguage } from "./code-options.ts";

type LanguageLoader = () => Promise<{ default: Language }>;
type StandaloneLanguage = Exclude<SyntaxLanguage, "mdx" | "plaintext">;

const loadTypeScript = () => import("@pierre/highlights/langs/typescript");
const loadJson = () => import("@pierre/highlights/langs/json");
const languageLoaders = {
  "angular-html": () => import("@pierre/highlights/langs/angular-html"),
  asm: () => import("@pierre/highlights/langs/asm"),
  astro: () => import("@pierre/highlights/langs/astro"),
  batch: () => import("@pierre/highlights/langs/bat"),
  c: () => import("@pierre/highlights/langs/c"),
  c3: () => import("@pierre/highlights/langs/c3"),
  clojure: () => import("@pierre/highlights/langs/clojure"),
  cmake: () => import("@pierre/highlights/langs/cmake"),
  cpp: () => import("@pierre/highlights/langs/cpp"),
  csharp: () => import("@pierre/highlights/langs/csharp"),
  css: () => import("@pierre/highlights/langs/css"),
  cuda: () => import("@pierre/highlights/langs/cuda"),
  dart: () => import("@pierre/highlights/langs/dart"),
  diff: () => import("@pierre/highlights/langs/diff"),
  dockerfile: () => import("@pierre/highlights/langs/docker"),
  elixir: () => import("@pierre/highlights/langs/elixir"),
  elm: () => import("@pierre/highlights/langs/elm"),
  erlang: () => import("@pierre/highlights/langs/erlang"),
  fortran: () => import("@pierre/highlights/langs/fortran-free-form"),
  "fortran-fixed-form": () => import("@pierre/highlights/langs/fortran-fixed-form"),
  fsharp: () => import("@pierre/highlights/langs/fsharp"),
  gdresource: () => import("@pierre/highlights/langs/gdresource"),
  gdscript: () => import("@pierre/highlights/langs/gdscript"),
  gdshader: () => import("@pierre/highlights/langs/gdshader"),
  gleam: () => import("@pierre/highlights/langs/gleam"),
  glsl: () => import("@pierre/highlights/langs/glsl"),
  go: () => import("@pierre/highlights/langs/go"),
  graphql: () => import("@pierre/highlights/langs/graphql"),
  groovy: () => import("@pierre/highlights/langs/groovy"),
  haskell: () => import("@pierre/highlights/langs/haskell"),
  hcl: () => import("@pierre/highlights/langs/terraform"),
  hlsl: () => import("@pierre/highlights/langs/hlsl"),
  html: () => import("@pierre/highlights/langs/html"),
  java: () => import("@pierre/highlights/langs/java"),
  javascript: loadTypeScript,
  json: loadJson,
  json5: () => import("@pierre/highlights/langs/json5"),
  jsonc: loadJson,
  jsonl: () => import("@pierre/highlights/langs/jsonl"),
  jsx: loadTypeScript,
  julia: () => import("@pierre/highlights/langs/julia"),
  kotlin: () => import("@pierre/highlights/langs/kotlin"),
  latex: () => import("@pierre/highlights/langs/latex"),
  less: () => import("@pierre/highlights/langs/less"),
  lisp: () => import("@pierre/highlights/langs/common-lisp"),
  lua: () => import("@pierre/highlights/langs/lua"),
  makefile: () => import("@pierre/highlights/langs/make"),
  markdown: () => import("@pierre/highlights/langs/markdown"),
  matlab: () => import("@pierre/highlights/langs/matlab"),
  nim: () => import("@pierre/highlights/langs/nim"),
  nix: () => import("@pierre/highlights/langs/nix"),
  objc: () => import("@pierre/highlights/langs/objective-c"),
  ocaml: () => import("@pierre/highlights/langs/ocaml"),
  pascal: () => import("@pierre/highlights/langs/pascal"),
  perl: () => import("@pierre/highlights/langs/perl"),
  php: () => import("@pierre/highlights/langs/php"),
  powershell: () => import("@pierre/highlights/langs/powershell"),
  protobuf: () => import("@pierre/highlights/langs/proto"),
  python: () => import("@pierre/highlights/langs/python"),
  r: () => import("@pierre/highlights/langs/r"),
  ruby: () => import("@pierre/highlights/langs/ruby"),
  rust: () => import("@pierre/highlights/langs/rust"),
  sass: () => import("@pierre/highlights/langs/sass"),
  scala: () => import("@pierre/highlights/langs/scala"),
  scss: () => import("@pierre/highlights/langs/scss"),
  shell: () => import("@pierre/highlights/langs/shellscript"),
  solidity: () => import("@pierre/highlights/langs/solidity"),
  sql: () => import("@pierre/highlights/langs/sql"),
  svelte: () => import("@pierre/highlights/langs/svelte"),
  swift: () => import("@pierre/highlights/langs/swift"),
  toml: () => import("@pierre/highlights/langs/toml"),
  tsrx: () => import("@pierre/highlights/langs/tsrx"),
  tsx: loadTypeScript,
  typescript: loadTypeScript,
  vue: () => import("@pierre/highlights/langs/vue"),
  wat: () => import("@pierre/highlights/langs/wasm"),
  wgsl: () => import("@pierre/highlights/langs/wgsl"),
  xml: () => import("@pierre/highlights/langs/xml"),
  yaml: () => import("@pierre/highlights/langs/yaml"),
  zig: () => import("@pierre/highlights/langs/zig"),
} satisfies Record<StandaloneLanguage, LanguageLoader>;

// Highlights delegates these template and markup regions to other lexers.
const templateLoaders = [languageLoaders.css, languageLoaders["angular-html"]];
const markupLoaders = [
  loadTypeScript,
  ...templateLoaders,
  languageLoaders.yaml,
  languageLoaders.less,
  languageLoaders.scss,
  languageLoaders.sass,
  () => import("@pierre/highlights/langs/stylus"),
];

function getLanguageLoaders(language: StandaloneLanguage) {
  const loader = languageLoaders[language];

  switch (language) {
    case "javascript":
    case "jsx":
    case "tsrx":
    case "tsx":
    case "typescript":
      return [loader, ...templateLoaders];
    case "astro":
    case "html":
    case "svelte":
    case "vue":
    case "xml":
      return [loader, ...markupLoaders];
    case "php":
      return [loader, languageLoaders.html, ...markupLoaders];
    default:
      return [loader];
  }
}

async function createHighlighter(loadLanguages: () => Promise<readonly Language[]>) {
  const [core, langs] = await Promise.all([import("@pierre/highlights/core"), loadLanguages()]);
  return core.createHighlighter({ langs, themes: [] });
}

type HighlighterKey = LanguageLoader | "plaintext" | "all";
let currentHighlighter: { key: HighlighterKey; promise: Promise<Highlighter> } | undefined;
const pendingHighlighters = new Map<HighlighterKey, Promise<Highlighter>>();

function loadHighlighter(key: HighlighterKey, loadLanguages: () => Promise<readonly Language[]>) {
  if (currentHighlighter?.key === key) {
    return currentHighlighter.promise;
  }

  let promise = pendingHighlighters.get(key);
  if (!promise) {
    const loading: Promise<Highlighter> = createHighlighter(loadLanguages)
      .catch((error: unknown) => {
        if (currentHighlighter?.promise === loading) {
          currentHighlighter = undefined;
        }
        throw error;
      })
      .finally(() => {
        if (pendingHighlighters.get(key) === loading) {
          pendingHighlighters.delete(key);
        }
      });
    pendingHighlighters.set(key, loading);
    promise = loading;
  }

  // Keep the most recent instance. Highlights caches the compiled language modules.
  currentHighlighter = { key, promise };
  return promise;
}

export function getHighlights(language: SyntaxLanguage = "typescript", source = "") {
  if (currentHighlighter?.key === "all") {
    return currentHighlighter.promise;
  }

  // Markdown delegates fenced code, inline HTML, and YAML front matter to other lexers.
  // A fence can name any built-in grammar, including ones outside the editor menu.
  if (language === "mdx" || (language === "markdown" && /```|~~~|<|---/.test(source))) {
    return loadHighlighter("all", async () => (await import("@pierre/highlights/langs")).langs);
  }
  if (language === "plaintext") {
    return loadHighlighter("plaintext", async () => []);
  }

  return loadHighlighter(languageLoaders[language], async () => {
    const loaded = await Promise.all(getLanguageLoaders(language).map((load) => load()));
    return loaded.map((module) => module.default);
  });
}
