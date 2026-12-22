import { parseColor } from "./color.ts";

export type GradientStop = {
  pos: number;
  r: number;
  g: number;
  b: number;
  a: number;
};

export type LinearGradientSpec = {
  angleDeg: number;
  dx: number;
  dy: number;
  stops: readonly GradientStop[];
};

/** A `circle` gradient whose centre is a fraction of the box it is painted in. */
export type RadialGradientSpec = {
  px: number;
  py: number;
  stops: readonly GradientStop[];
};

function clamp01(value: number): number {
  return value < 0 ? 0 : value > 1 ? 1 : value;
}

export function makeStop(pos: number, color: string, alphaPercent = 100): GradientStop {
  const { r, g, b, a } = parseColor(color);
  return { pos, r, g, b, a: clamp01((alphaPercent / 100) * a) };
}

export function makeLinearGradient(
  angleDeg: number,
  stops: readonly GradientStop[],
): LinearGradientSpec {
  const rad = (angleDeg * Math.PI) / 180;
  return { angleDeg, dx: Math.sin(rad), dy: -Math.cos(rad), stops };
}

/** Interpolates premultiplied stops, as CSS gradients do, into `out` [r,g,b,a]. */
function evalStops(stops: readonly GradientStop[], t: number, out: Float32Array): void {
  let index = 0;
  while (index < stops.length - 2 && t > stops[index + 1].pos) {
    index += 1;
  }
  const s0 = stops[index];
  const s1 = stops[index + 1];
  const span = s1.pos - s0.pos;
  const f = span > 0 ? clamp01((t - s0.pos) / span) : 0;

  const a0 = s0.a;
  const a1 = s1.a;
  const a = a0 + (a1 - a0) * f;
  if (a <= 1e-6) {
    out[0] = 0;
    out[1] = 0;
    out[2] = 0;
    out[3] = 0;
    return;
  }

  out[0] = (s0.r * a0 + (s1.r * a1 - s0.r * a0) * f) / a;
  out[1] = (s0.g * a0 + (s1.g * a1 - s0.g * a0) * f) / a;
  out[2] = (s0.b * a0 + (s1.b * a1 - s0.b * a0) * f) / a;
  out[3] = a;
}

/** Evaluates a CSS `linear-gradient(...)` into `out` [r,g,b,a]. */
export function evalLinearGradient(
  grad: LinearGradientSpec,
  x: number,
  y: number,
  width: number,
  height: number,
  out: Float32Array,
): void {
  const { dx, dy, stops } = grad;
  const len = Math.abs(width * dx) + Math.abs(height * dy);
  const t = len > 0 ? ((x - width * 0.5) * dx + (y - height * 0.5) * dy) / len + 0.5 : 0;
  evalStops(stops, t, out);
}

/** Evaluates a CSS `radial-gradient(circle at px py, ...)` (farthest-corner) into `out` [r,g,b,a]. */
export function evalRadialGradient(
  { px, py, stops }: RadialGradientSpec,
  x: number,
  y: number,
  width: number,
  height: number,
  out: Float32Array,
): void {
  const cx = px * width;
  const cy = py * height;
  const rx = Math.max(cx, width - cx);
  const ry = Math.max(cy, height - cy);
  const dx = x - cx;
  const dy = y - cy;
  // Runs millions of times per snapshot, where Math.hypot is several times slower.
  evalStops(stops, Math.sqrt((dx * dx + dy * dy) / (rx * rx + ry * ry)), out);
}

/** Paints straight-alpha `src` over the opaque colour in `dst`. */
export function blendOverOpaque(dst: Float32Array, src: Float32Array): void {
  const a = src[3];
  if (a <= 0) {
    return;
  }
  const inv = 1 - a;
  dst[0] = src[0] * a + dst[0] * inv;
  dst[1] = src[1] * a + dst[1] * inv;
  dst[2] = src[2] * a + dst[2] * inv;
}
