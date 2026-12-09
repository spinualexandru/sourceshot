import { describe, expect, it } from "vite-plus/test";
import { dedentCode, isLikelyBinary, normalizeLineEndings } from "./selection.ts";

describe("normalizeLineEndings", () => {
  it("converts CRLF and CR to LF", () => {
    expect(normalizeLineEndings("a\r\nb\rc\n")).toBe("a\nb\nc\n");
  });
});

describe("dedentCode", () => {
  it("strips common leading spaces while preserving nested indentation", () => {
    const input = "    function greet() {\n      return 'hi';\n    }";
    expect(dedentCode(input)).toBe("function greet() {\n  return 'hi';\n}");
  });

  it("ignores blank lines when computing common indentation", () => {
    const input = "      const a = 1;\n\n      const b = 2;";
    expect(dedentCode(input)).toBe("const a = 1;\n\nconst b = 2;");
  });

  it("strips common leading tabs", () => {
    const input = "\t\tif (ok) {\n\t\t\tgo();\n\t\t}";
    expect(dedentCode(input)).toBe("if (ok) {\n\tgo();\n}");
  });

  it("leaves already flush-left code untouched", () => {
    const input = "const x = 1;\n  const y = 2;";
    expect(dedentCode(input)).toBe(input);
  });
});

describe("isLikelyBinary", () => {
  it("accepts UTF-8 source text including unicode", () => {
    const bytes = new TextEncoder().encode('const greeting = "こんにちは";\n');
    expect(isLikelyBinary(bytes)).toBe(false);
  });

  it("rejects buffers containing NUL bytes such as PNG images", () => {
    const pngHeader = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00]);
    expect(isLikelyBinary(pngHeader)).toBe(true);
  });
});
