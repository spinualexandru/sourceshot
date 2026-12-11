import type { Theme } from "@pierre/highlights/core";
import { describe, expect, it, vi } from "vite-plus/test";
import { type SyntaxLanguage, syntaxLanguageOptions } from "./code-options.ts";
import { getHighlights } from "./highlights-browser.ts";
import { getHighlights as getNodeHighlights } from "./highlights-node.ts";

const theme: Theme = {
  name: "Syntax colors",
  appearance: "dark",
  style: {
    syntax: {
      constant: { color: "#68d2ea" },
      function: { color: "#71e6a3" },
      keyword: { color: "#fc9289" },
      number: { color: "#d2aff4" },
      property: { color: "#ed984c" },
      string: { color: "#edd477" },
      tag: { color: "#93d47e" },
    },
  },
};
const decoder = new TextDecoder();

async function expectSameHighlighting(
  lang: SyntaxLanguage,
  code: string,
  loadHighlights = getHighlights,
) {
  const [browser, node] = await Promise.all([loadHighlights(lang, code), getNodeHighlights()]);
  const expected = decoder.decode(node.codeToHtml(code, { lang, theme }));
  expect(decoder.decode(browser.codeToHtml(code, { lang, theme }))).toBe(expected);
}

describe("website highlighting", () => {
  it.each(syntaxLanguageOptions.filter(({ value }) => value !== "markdown" && value !== "mdx"))(
    "loads the selected $label lexer with the same output as the Node engine",
    async ({ value }) => {
      await expectSameHighlighting(value, "const x = 42;\n// done\n<p>hello world</p>\n");
    },
  );

  it("reuses pending highlighters when switching between families and aliases", async () => {
    const javascript = getHighlights("javascript");
    const json = getHighlights("json");
    expect(getHighlights("tsx")).toBe(javascript);
    expect(getHighlights("jsonc")).toBe(json);
    await Promise.all([javascript, json]);
  });

  it("releases the previous instance when switching to another lexer", async () => {
    const previous = await getHighlights("typescript");
    await getHighlights("python");
    expect(await getHighlights("typescript")).not.toBe(previous);
  });

  it.each<[SyntaxLanguage, string]>([
    [
      "typescript",
      'import { Component } from "@angular/core";\n@Component({ template: `<div [hidden]="hide">{{ x + 1 }}</div>`, styles: [`.name { color: red }`] })\nclass Test {}',
    ],
    ["html", "<script>const thing = true;</script><style>body { color: red }</style>"],
    [
      "vue",
      '<template><p v-if="x">{{ msg + 1 }}</p></template>\n<script lang="ts">const x: number = 1</script>\n<style lang="scss">$color: red; p { color: $color; }</style>',
    ],
    ["php", '<script>const a = 2;</script>\n<?php echo "Hello world!"; ?>'],
  ])("matches Node highlighting for embedded code in %s", (lang, code) =>
    expectSameHighlighting(lang, code),
  );

  it("loads only Markdown for text with references, inline code and indented code blocks", async () => {
    const source =
      "# Header\n\n> A quote with `inline code`.\n\n    const answer = 42;\n\n[doc][ref]\n\n[ref]: https://example.com/\n";
    await expectSameHighlighting("markdown", source);
    const markdown = await getHighlights("markdown", source);
    expect(() => markdown.codeToHtml("const a = 1;", { lang: "javascript", theme })).toThrow(
      "language is not loaded",
    );
  });

  it.each<[string, SyntaxLanguage, string]>([
    ["a quoted tilde fence", "markdown", "> ~~~mjs\n> const answer = 42;\n> ~~~"],
    ["embedded HTML", "markdown", "<script>const thing = true;</script>"],
    ["YAML front matter", "markdown", "---\ntitle: A title\n---\n# Heading"],
    ["MDX expressions", "mdx", 'import { Test } from "./test";\n\n<Test state={ true } />'],
  ])("keeps embedded highlighting when the document contains %s", async (_marker, lang, source) => {
    vi.resetModules();
    const { getHighlights: loadHighlights } = await import("./highlights-browser.ts");
    const allLanguages = loadHighlights(lang, source);
    expect(loadHighlights("rust")).toBe(allLanguages);
    await expectSameHighlighting(lang, source, loadHighlights);
  });

  it("supports fence aliases and languages outside the editor's menu, then reuses that engine", async () => {
    await expectSameHighlighting(
      "markdown",
      '# Header\n\n```mjs\nconst answer = 42;\n```\n\n```elisp\n(defun greet () (message "hi"))\n```',
    );
    await expectSameHighlighting(
      "mdx",
      'import { Test } from "./test";\n\n<Test state={ true } />\n\n```nix\nlet a = 1; in a\n```',
    );
    expect(getHighlights("rust")).toBe(getHighlights("markdown"));
  });
});
