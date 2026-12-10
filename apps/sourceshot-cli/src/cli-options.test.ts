import { InvalidArgumentError } from "commander";
import { describe, expect, it } from "vite-plus/test";
import { parseMaxWidth, parseNumber } from "./cli-options.ts";

describe("parseNumber", () => {
  const scale = parseNumber(0.1, 8);

  it.each([
    ["2", 2],
    ["0.5", 0.5],
    [".5", 0.5],
    ["8", 8],
    ["3.", 3],
    ["+2", 2],
    ["5e-1", 0.5],
  ])("accepts %s", (value, expected) => {
    expect(scale(value)).toBe(expected);
  });

  it.each(["2oops", "1e1", "0x2", "", " 2", "2 ", "-1", "NaN", "Infinity", "0.05", "9"])(
    "rejects %j",
    (value) => {
      expect(() => scale(value)).toThrow(InvalidArgumentError);
    },
  );
});

describe("parseMaxWidth", () => {
  it("maps none to no ceiling", () => {
    expect(parseMaxWidth("none")).toBeUndefined();
  });

  it("accepts a positive whole number of pixels", () => {
    expect(parseMaxWidth("1126")).toBe(1126);
  });

  it.each(["120px", "0", "-5", "12.5", "", "None", "1e3", "9007199254740992"])(
    "rejects %j",
    (value) => {
      expect(() => parseMaxWidth(value)).toThrow(InvalidArgumentError);
    },
  );
});
