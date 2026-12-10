import { readdir, readFile } from "node:fs/promises";
import { describe, expect, it } from "vite-plus/test";
import { renderCodeHtml, renderCodeTokens } from "./code-highlight.ts";

/** The text a browser would show for the markup, entities decoded. */
function textContent(html: string) {
  return html
    .replace(/<[^>]*>/g, "")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&quot;", '"')
    .replaceAll("&#39;", "'")
    .replaceAll("&amp;", "&");
}

describe("renderCodeHtml", () => {
  it("wraps the code in a .highlights block coloured with the theme foreground", async () => {
    const html = await renderCodeHtml("x", "plaintext", "mono");

    expect(html).toMatch(/^<pre class="highlights" style="[^"]*\bcolor:#252a27[^"]*"><code>/);
    expect(html).toMatch(/<\/code><\/pre>$/);
  });

  it("escapes markup in the source", async () => {
    const source = `<a href="x">&amp; 'y'</a>`;
    const html = await renderCodeHtml(source, "plaintext", "mono");

    expect(html).not.toContain("<a ");
    expect(html).toContain("&lt;a href=");
    expect(html).toContain("&amp;amp;");
    expect(textContent(html)).toBe(source);
  });

  it("styles tokens inline from the theme's syntax palette", async () => {
    const html = await renderCodeHtml("const answer = 42; // done", "typescript", "mono");

    expect(html).toMatch(/<span style="color:#62486d;font-weight:700">const\s*<\/span>/);
    expect(html).toMatch(/<span style="color:#68736c;font-style:italic[^"]*">\/\/ done/);
  });

  it("follows the selected theme", async () => {
    const html = await renderCodeHtml("const x = 1;", "typescript", "mono-dark");

    expect(html).toContain("color:#efb6db");
    expect(html).not.toContain("color:#62486d");
  });

  it.each([
    ["blank lines between code", "a\n\n\nb"],
    ["a trailing newline", "a\nb\n"],
    ["indentation and tabs", "if (x) {\n\treturn 1;\n  }"],
    ["CJK and emoji", "const 名前 = '日本語 😀';"],
  ])("keeps %s intact", async (_, source) => {
    expect(textContent(await renderCodeHtml(source, "typescript", "mono"))).toBe(source);
  });

  it("renders an empty editor as a single blank line", async () => {
    expect(textContent(await renderCodeHtml("", "typescript", "mono"))).toBe(" ");
  });

  it("decodes each result before the next call reuses WebAssembly memory", async () => {
    const [first, second] = await Promise.all([
      renderCodeHtml("first()", "javascript", "mono"),
      renderCodeHtml("second()", "javascript", "mono"),
    ]);

    expect(textContent(first)).toBe("first()");
    expect(textContent(second)).toBe("second()");
  });

  it("agrees with the token grid the CLI renders from", async () => {
    const source = 'fn main() {\n    println!("hi");\n}\n';
    const html = await renderCodeHtml(source, "auto", "ocean");
    const { tokens } = await renderCodeTokens(source, "auto", "ocean");
    const tokenText = tokens.map((line) => line.map((token) => token.content).join("")).join("\n");

    expect(textContent(html)).toBe(tokenText);
  });
});

describe("renderCodeTokens", () => {
  it("reports bold and italic from the theme", async () => {
    const { tokens } = await renderCodeTokens("// note\nconst x = 1;", "typescript", "mono");
    const [comment] = tokens[0];
    const keyword = tokens[1].find((token) => token.content.trim() === "const");

    expect(comment).toMatchObject({ italic: true, bold: false, color: "#68736c" });
    expect(keyword).toMatchObject({ bold: true, color: "#62486d" });
  });

  it("returns the theme's foreground and background", async () => {
    expect(await renderCodeTokens("x", "plaintext", "peach")).toMatchObject({
      fg: "#562e30",
      bg: "#fff8f5",
    });
  });
});

describe("lazy WebAssembly", () => {
  it("never imports Highlights statically, so loading core does not instantiate it", async () => {
    const directory = new URL(".", import.meta.url);
    const files = (await readdir(directory)).filter(
      (file) => file.endsWith(".ts") && !file.endsWith(".test.ts"),
    );

    for (const file of files) {
      const source = await readFile(new URL(file, directory), "utf8");
      // `import type` is erased; anything else would load the WebAssembly on import.
      expect(source, file).not.toMatch(/^import\s+(?!type\b)[^;]*["']@pierre\/highlights["']/m);
    }
  });
});
