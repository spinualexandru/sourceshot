import { describe, expect, it } from "vite-plus/test";
import { clipLines, maxColumns, toCodeLines, trimTrailingBlankLines } from "./code-lines.ts";

const plain = (content: string) => [[{ content, offset: 0 }]];

describe("toCodeLines", () => {
  it("expands a leading tab to the next tab stop", () => {
    const [line] = toCodeLines(plain("\tab"), "#000");

    expect(line.spans[0].text).toBe("  ab");
    expect(line.columns).toBe(4);
  });

  it("advances a tab only to the next stop, not a full width", () => {
    const [line] = toCodeLines(plain("a\tb"), "#000");

    expect(line.spans[0].text).toBe("a b");
    expect(line.columns).toBe(3);
  });

  it("falls back to the theme foreground when a token has no colour", () => {
    const [line] = toCodeLines(plain("x"), "#123456");

    expect(line.spans[0].color).toBe("#123456");
  });

  it("counts wide characters as two columns", () => {
    const [line] = toCodeLines(plain("日本"), "#000");

    expect(line.columns).toBe(4);
  });

  it("counts an astral character as a single column", () => {
    const [line] = toCodeLines(plain("𝄞"), "#000");

    expect(line.columns).toBe(1);
  });

  it("measures mixed ASCII and CJK by display width", () => {
    const [line] = toCodeLines(plain("a日b本c"), "#000");

    expect(line.columns).toBe(7);
  });

  it("counts a base letter and its combining mark as one column", () => {
    const [line] = toCodeLines(plain("cafe\u0301!"), "#000");

    expect(line.spans[0].text).toBe("cafe\u0301!");
    expect(line.columns).toBe(5);
  });

  it("counts an emoji ZWJ sequence as one wide character", () => {
    expect(toCodeLines(plain("👩‍💻"), "#000")[0].columns).toBe(2);
  });

  it("counts fullwidth forms and Hangul as two columns", () => {
    expect(toCodeLines(plain("ＡＢ한"), "#000")[0].columns).toBe(6);
  });

  it("advances tab stops from the display column, not the code point count", () => {
    // 日 fills columns 0-1, so the tab must jump straight to the next stop at 4.
    const [line] = toCodeLines(plain("日x\ty"), "#000");

    expect(line.spans[0].text).toBe("日x y");
    expect(line.columns).toBe(5);
  });

  it("carries the tab stop across token boundaries", () => {
    const [line] = toCodeLines(
      [
        [
          { content: "名", offset: 0 },
          { content: "\tz", offset: 1 },
        ],
      ],
      "#000",
    );

    expect(line.spans.map((span) => span.text)).toEqual(["名", "  z"]);
    expect(line.columns).toBe(5);
  });

  it("carries token bold and italic onto the span", () => {
    const [line] = toCodeLines([[{ content: "k", offset: 0, bold: true, italic: true }]], "#000");

    expect(line.spans[0]).toMatchObject({ bold: true, italic: true });
  });
});

describe("trailing whitespace", () => {
  it("does not count trailing spaces towards the width", () => {
    const [padded] = toCodeLines(plain("abc   "), "#000");
    const [bare] = toCodeLines(plain("abc"), "#000");

    expect(padded.columns).toBe(bare.columns);
  });

  it("does not count a trailing tab towards the width", () => {
    expect(toCodeLines(plain("abc\t"), "#000")[0].columns).toBe(3);
  });

  it("reports a whitespace-only line as empty", () => {
    expect(toCodeLines(plain("    "), "#000")[0].columns).toBe(0);
  });

  it("ignores trailing spaces after wide characters", () => {
    expect(toCodeLines(plain("日本   "), "#000")[0].columns).toBe(4);
  });

  it("ignores trailing ideographic spaces", () => {
    expect(toCodeLines(plain("ab\u3000\u3000"), "#000")[0].columns).toBe(2);
  });

  it("still counts interior whitespace", () => {
    expect(toCodeLines(plain("a   b"), "#000")[0].columns).toBe(5);
  });

  it("keeps leading indentation in the width", () => {
    expect(toCodeLines(plain("    x"), "#000")[0].columns).toBe(5);
  });
});

describe("trimTrailingBlankLines", () => {
  it("drops the empty line left by a trailing newline", () => {
    const lines = toCodeLines([...plain("code"), []], "#000");

    expect(trimTrailingBlankLines(lines)).toHaveLength(1);
  });

  it("drops several trailing blank lines", () => {
    const lines = toCodeLines([...plain("code"), [], [], []], "#000");

    expect(trimTrailingBlankLines(lines)).toHaveLength(1);
  });

  it("preserves blank lines between code", () => {
    const lines = toCodeLines([...plain("a"), [], ...plain("b")], "#000");

    expect(trimTrailingBlankLines(lines)).toHaveLength(3);
  });

  it("keeps one line when everything is blank", () => {
    expect(trimTrailingBlankLines(toCodeLines([[], []], "#000"))).toHaveLength(1);
  });
});

describe("clipLines", () => {
  it("leaves lines that fit untouched", () => {
    const lines = toCodeLines(plain("short"), "#000");

    expect(clipLines(lines, 40)).toEqual(lines);
  });

  it("truncates lines past the visible column budget", () => {
    const lines = toCodeLines(plain("y".repeat(200)), "#000");
    const [clipped] = clipLines(lines, 50);

    expect(clipped.columns).toBeLessThanOrEqual(52);
    expect(clipped.spans[0].text.length).toBeLessThanOrEqual(52);
  });

  it("clips by display columns, so wide text keeps the same visible width as ASCII", () => {
    const lines = toCodeLines(plain("漢".repeat(100)), "#000");
    const [clipped] = clipLines(lines, 50);

    // Budget is 52 columns (50 plus two of edge slack): exactly 26 wide characters.
    expect(clipped.spans[0].text).toBe("漢".repeat(26));
    expect(clipped.columns).toBe(52);
  });

  it("never splits a wide character at the edge", () => {
    const lines = toCodeLines(plain(`a${"漢".repeat(60)}`), "#000");
    const [clipped] = clipLines(lines, 50);

    // 1 + 25 * 2 = 51 columns fit; a 26th wide character would need 53.
    expect(clipped.spans[0].text).toBe(`a${"漢".repeat(25)}`);
    expect(clipped.columns).toBe(51);
  });

  it("keeps combining marks with their base when clipping", () => {
    const lines = toCodeLines(plain("e\u0301".repeat(80)), "#000");
    const [clipped] = clipLines(lines, 10);

    expect(clipped.spans[0].text).toBe("e\u0301".repeat(12));
  });

  it("keeps the edge slack so a partially visible glyph still renders", () => {
    const lines = toCodeLines(plain("x".repeat(100)), "#000");

    expect(clipLines(lines, 49.5)[0].spans[0].text).toHaveLength(52);
  });

  it("keeps span styles and drops spans past the budget", () => {
    const lines = toCodeLines(
      [
        [
          { content: "日本語", offset: 0, color: "#111", bold: true },
          { content: "x".repeat(20), offset: 3, color: "#222", italic: true },
          { content: "tail", offset: 23, color: "#333" },
        ],
      ],
      "#000",
    );
    const [clipped] = clipLines(lines, 8);

    expect(clipped.spans).toEqual([
      { text: "日本語", color: "#111", bold: true, italic: false },
      { text: "xxxx", color: "#222", bold: false, italic: true },
    ]);
    expect(clipped.columns).toBe(10);
  });

  it("keeps every line when the budget is unbounded", () => {
    const lines = toCodeLines(plain("y".repeat(200)), "#000");

    expect(clipLines(lines, Infinity)).toEqual(lines);
  });
});

describe("maxColumns", () => {
  it("returns the widest line", () => {
    expect(
      maxColumns(toCodeLines([...plain("ab"), [{ content: "abcd", offset: 0 }]], "#000")),
    ).toBe(4);
  });
});
