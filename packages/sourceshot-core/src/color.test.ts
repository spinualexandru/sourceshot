import { describe, expect, it } from "vite-plus/test";
import { parseColor } from "./color.ts";

describe("parseColor", () => {
  it("reads shorthand hex", () => {
    expect(parseColor("#f00")).toEqual({ r: 255, g: 0, b: 0, a: 1 });
  });

  it("reads full hex", () => {
    expect(parseColor("#222323")).toEqual({ r: 34, g: 35, b: 35, a: 1 });
  });

  it("reads rgba()", () => {
    expect(parseColor("rgba(34, 35, 35, 0.5)")).toEqual({ r: 34, g: 35, b: 35, a: 0.5 });
  });

  it("rejects unsupported syntax", () => {
    expect(() => parseColor("hsl(0 0% 0%)")).toThrow();
  });
});
