export type Rgba = { r: number; g: number; b: number; a: number };

const hexPattern = /^#([\da-f]{3,8})$/i;
const rgbPattern = /^rgba?\(([^)]+)\)$/i;

/** Reads the hex and `rgb()`/`rgba()` colours themes are written in. */
export function parseColor(value: string): Rgba {
  const input = value.trim();
  const hex = hexPattern.exec(input);

  if (hex) {
    const digits = hex[1];

    if (digits.length === 3 || digits.length === 4) {
      const r = digits[0];
      const g = digits[1];
      const b = digits[2];
      const a = digits[3] ?? "f";
      return {
        r: Number.parseInt(`${r}${r}`, 16),
        g: Number.parseInt(`${g}${g}`, 16),
        b: Number.parseInt(`${b}${b}`, 16),
        a: Number.parseInt(`${a}${a}`, 16) / 255,
      };
    }

    return {
      r: Number.parseInt(digits.slice(0, 2), 16),
      g: Number.parseInt(digits.slice(2, 4), 16),
      b: Number.parseInt(digits.slice(4, 6), 16),
      a: digits.length === 8 ? Number.parseInt(digits.slice(6, 8), 16) / 255 : 1,
    };
  }

  const rgb = rgbPattern.exec(input);

  if (rgb) {
    const parts = rgb[1]
      .split(/[\s,/]+/)
      .filter(Boolean)
      .map(Number);
    return { r: parts[0] ?? 0, g: parts[1] ?? 0, b: parts[2] ?? 0, a: parts[3] ?? 1 };
  }

  throw new Error(`Unsupported colour value: ${value}`);
}
