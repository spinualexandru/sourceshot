import { type AppTheme, getThemeDefinition } from "@sourceshot/core";
import { type Rgba, adjust, mix, parseColor } from "./color.ts";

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

export type RadialGlowSpec = {
  px: number;
  py: number;
  r: number;
  g: number;
  b: number;
  strength: number;
  from: number;
  to: number;
};

export type ShadowSpec = {
  dx: number;
  dy: number;
  sigma: number;
  r: number;
  g: number;
  b: number;
  a: number;
};

export type InsetHighlightSpec = {
  dx: number;
  dy: number;
  spread: number;
  r: number;
  g: number;
  b: number;
  a: number;
};

export type ThemePaint = {
  frameBase: LinearGradientSpec;
  frameGlows: readonly RadialGlowSpec[];
  grainOpacity: number;
  cardBorder: LinearGradientSpec;
  cardFillTint: Rgba;
  cardFill: LinearGradientSpec;
  cardGlows: readonly RadialGlowSpec[];
  cardOverlayOpacity: number;
  cardOverlayLinear: LinearGradientSpec;
  cardOverlayRadial: RadialGlowSpec;
  cardHairline: Rgba;
  shadows: readonly ShadowSpec[];
  insetHighlights: readonly InsetHighlightSpec[];
  codeForeground: string;
};

function clamp01(value: number): number {
  return value < 0 ? 0 : value > 1 ? 1 : value;
}

function makeLinearGradient(angleDeg: number, stops: readonly GradientStop[]): LinearGradientSpec {
  const rad = (angleDeg * Math.PI) / 180;
  return {
    angleDeg,
    dx: Math.sin(rad),
    dy: -Math.cos(rad),
    stops,
  };
}

const themePaintCache = new Map<AppTheme, ThemePaint>();

/**
 * Resolves a theme's CSS custom properties into structured numeric paint parameters
 * matching `theme-style.ts` and the website's `style.css` without CSS string parsing.
 */
export function resolveThemePaint(theme: AppTheme): ThemePaint {
  const cached = themePaintCache.get(theme);
  if (cached) {
    return cached;
  }

  const { variables } = getThemeDefinition(theme);
  const light = Number.parseFloat(variables["--glass-reflex-light"]);
  const dark = Number.parseFloat(variables["--glass-reflex-dark"]);
  const pct = (value: string) => Number.parseFloat(value);

  const stop = (pos: number, hex: string, alphaPercent = 100): GradientStop => {
    const c = parseColor(hex);
    return { pos, r: c.r, g: c.g, b: c.b, a: clamp01((alphaPercent / 100) * c.a) };
  };

  const glow = (
    pxPct: number,
    pyPct: number,
    hex: string,
    strengthPct: number,
    fromPct: number,
    toPct: number,
  ): RadialGlowSpec => {
    const c = parseColor(hex);
    return {
      px: pxPct / 100,
      py: pyPct / 100,
      r: c.r,
      g: c.g,
      b: c.b,
      strength: clamp01((strengthPct / 100) * c.a),
      from: fromPct / 100,
      to: toPct / 100,
    };
  };

  const glassLight = variables["--glass-light"];
  const glassDark = variables["--glass-dark"];
  const glass = variables["--glass"];

  const backdrop = mix(variables["--bg"], variables["--bg-glow-rose"], 0.35);
  const saturation = pct(variables["--glass-saturation"]) / 100;
  const cardFillTint = parseColor(adjust(backdrop, saturation, 1.08));

  const topReflex = light * pct(variables["--code-container-top-reflex"]);
  const darkRgb = parseColor(glassDark);
  const lightRgb = parseColor(glassLight);

  const paint: ThemePaint = {
    frameBase: makeLinearGradient(135, [
      stop(0, variables["--bg-glow-light"]),
      stop(0.38, variables["--bg"]),
      stop(0.72, variables["--bg-glow-rose"]),
      stop(1, variables["--bg-glow-warm"]),
    ]),
    frameGlows: [
      glow(16, 18, variables["--bg-glow-warm"], 72, 22, 50),
      glow(50, 48, variables["--bg-glow-violet"], 62, 18, 46),
      glow(78, 22, variables["--bg-glow-rose"], 76, 20, 52),
      glow(10, 82, variables["--bg-glow-light"], 74, 16, 42),
    ],
    grainOpacity: Number.parseFloat(variables["--bg-noise-opacity"]),
    cardBorder: makeLinearGradient(45, [
      stop(0, glassLight, pct(variables["--code-container-border-start"])),
      stop(0.22, glassLight, 40),
      stop(0.38, glassDark, 16),
      stop(0.62, glass, 48),
      stop(0.78, glassDark, 11),
      stop(1, glassLight, pct(variables["--code-container-border-end"])),
    ]),
    cardFillTint,
    cardFill: makeLinearGradient(145, [
      stop(0, variables["--code-container-bg"], pct(variables["--code-container-fill-start"])),
      stop(0.46, glass, pct(variables["--code-container-fill-mid"])),
      stop(1, glassLight, pct(variables["--code-container-shine"])),
    ]),
    cardGlows: [
      glow(50, 100, glassDark, dark * 9, 0, 48),
      glow(82, 0, glassLight, topReflex, 18, 44),
    ],
    cardOverlayOpacity: Number.parseFloat(variables["--code-container-overlay-opacity"]),
    cardOverlayLinear: makeLinearGradient(115, [
      stop(0, glassLight, light * 34),
      stop(0.28, glassLight, 0),
      stop(0.7, glassDark, 0),
      stop(1, glassDark, dark * 6),
    ]),
    cardOverlayRadial: glow(82, 88, variables["--bg-glow-rose"], 14, 0, 44),
    cardHairline: {
      r: lightRgb.r,
      g: lightRgb.g,
      b: lightRgb.b,
      a: clamp01(((light * 14) / 100) * lightRgb.a),
    },
    shadows: [
      // Painted back-to-front: broad ambient shadow then tight contact shadow.
      {
        dx: 0,
        dy: 18,
        sigma: 23,
        r: darkRgb.r,
        g: darkRgb.g,
        b: darkRgb.b,
        a: clamp01(((dark * 18) / 100) * darkRgb.a),
      },
      {
        dx: 0,
        dy: 1,
        sigma: 3,
        r: darkRgb.r,
        g: darkRgb.g,
        b: darkRgb.b,
        a: clamp01(((dark * 10) / 100) * darkRgb.a),
      },
    ],
    insetHighlights: [
      {
        dx: -3,
        dy: -2,
        spread: -2,
        r: lightRgb.r,
        g: lightRgb.g,
        b: lightRgb.b,
        a: clamp01(((light * 78) / 100) * lightRgb.a),
      },
      {
        dx: 2,
        dy: 3,
        spread: -2,
        r: lightRgb.r,
        g: lightRgb.g,
        b: lightRgb.b,
        a: clamp01(((light * 92) / 100) * lightRgb.a),
      },
    ],
    codeForeground: variables["--text-h"],
  };

  themePaintCache.set(theme, paint);
  return paint;
}

/** Analytical signed distance to a rounded rectangle (negative inside, positive outside). */
export function sdRoundedRect(
  px: number,
  py: number,
  cx: number,
  cy: number,
  hx: number,
  hy: number,
  radius: number,
): number {
  const r = Math.min(radius, hx, hy);
  const qx = Math.abs(px - cx) - (hx - r);
  const qy = Math.abs(py - cy) - (hy - r);
  const ox = qx > 0 ? qx : 0;
  const oy = qy > 0 ? qy : 0;
  const inside = qx > qy ? qx : qy;
  return Math.hypot(ox, oy) + (inside < 0 ? inside : 0) - r;
}

/** Evaluates a CSS linear gradient with premultiplied-alpha stop interpolation into `out` [r,g,b,a]. */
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
  let t = len > 0 ? ((x - width * 0.5) * dx + (y - height * 0.5) * dy) / len + 0.5 : 0;
  if (t <= 0) {
    t = 0;
  } else if (t >= 1) {
    t = 1;
  }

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

/** Evaluates a CSS `radial-gradient(circle at px% py%, ...)` (farthest-corner) into `out` [r,g,b,a]. */
export function evalRadialGlow(
  glow: RadialGlowSpec,
  x: number,
  y: number,
  width: number,
  height: number,
  out: Float32Array,
): void {
  const cx = glow.px * width;
  const cy = glow.py * height;
  const rx = cx > width - cx ? cx : width - cx;
  const ry = cy > height - cy ? cy : height - cy;
  const maxR = Math.hypot(rx, ry);
  const d = maxR > 0 ? Math.hypot(x - cx, y - cy) / maxR : 0;

  let a: number;
  if (d <= glow.from) {
    a = glow.strength;
  } else if (d >= glow.to) {
    a = 0;
  } else {
    a = glow.strength * (1 - (d - glow.from) / (glow.to - glow.from));
  }

  out[0] = glow.r;
  out[1] = glow.g;
  out[2] = glow.b;
  out[3] = a;
}

export type Shadow9Slice = {
  buf: Float32Array;
  side: number;
  pad: number;
  half: number;
};

const shadowSliceCache = new Map<string, Shadow9Slice>();

function boxesForGauss(sigma: number, count: number): [number, number, number] {
  const ideal = Math.sqrt((12 * sigma * sigma) / count + 1);
  let wl = Math.floor(ideal);
  if (wl % 2 === 0) {
    wl -= 1;
  }
  const wu = wl + 2;
  const mIdeal =
    (12 * sigma * sigma - count * wl * wl - 4 * count * wl - 3 * count) / (-4 * wl - 4);
  const m = Math.round(mIdeal);
  return [m > 0 ? wl : wu, m > 1 ? wl : wu, m > 2 ? wl : wu];
}

function boxBlurHorizontal(src: Float32Array, dst: Float32Array, side: number, radius: number) {
  const inv = 1 / (radius * 2 + 1);
  for (let y = 0; y < side; y += 1) {
    const row = y * side;
    let acc = 0;
    for (let x = 0; x <= radius; x += 1) {
      acc += src[row + x];
    }
    for (let x = 0; x < side; x += 1) {
      dst[row + x] = acc * inv;
      const removeIdx = x - radius;
      const addIdx = x + radius + 1;
      if (removeIdx >= 0) {
        acc -= src[row + removeIdx];
      }
      if (addIdx < side) {
        acc += src[row + addIdx];
      }
    }
  }
}

function boxBlurVertical(src: Float32Array, dst: Float32Array, side: number, radius: number) {
  const inv = 1 / (radius * 2 + 1);
  for (let x = 0; x < side; x += 1) {
    let acc = 0;
    for (let y = 0; y <= radius; y += 1) {
      acc += src[y * side + x];
    }
    for (let y = 0; y < side; y += 1) {
      dst[y * side + x] = acc * inv;
      const removeIdx = y - radius;
      const addIdx = y + radius + 1;
      if (removeIdx >= 0) {
        acc -= src[removeIdx * side + x];
      }
      if (addIdx < side) {
        acc += src[addIdx * side + x];
      }
    }
  }
}

/**
 * Precomputes a 2D separable Gaussian-blurred rounded rectangle (via exact-variance
 * O(N) 3-pass sliding-window box blur) into a small square 9-slice patch. Sampling
 * stretches cleanly to any card size in O(1) per pixel (~1.5 ms cold, 0 ms cached).
 */
export function getShadow9Slice(radius: number, sigma: number): Shadow9Slice {
  const key = `${radius}_${sigma}`;
  const cached = shadowSliceCache.get(key);
  if (cached) {
    return cached;
  }

  const kr = Math.ceil(sigma * 3);
  const pad = Math.ceil(sigma * 3.2);
  // Ensure the proxy rectangle interior extends at least `radius + kr` past each edge
  // so corners never bleed into opposite edges or the straight-edge 9-slice seam.
  const half = pad + Math.ceil(radius) + kr + 2;
  const side = half * 2;
  const rectSize = side - pad * 2;
  const buf = new Float32Array(side * side);
  const tmp = new Float32Array(side * side);
  const cx = side * 0.5;
  const cy = side * 0.5;
  const hx = rectSize * 0.5;
  const hy = rectSize * 0.5;

  for (let y = 0; y < side; y += 1) {
    const row = y * side;
    for (let x = 0; x < side; x += 1) {
      buf[row + x] = clamp01(0.5 - sdRoundedRect(x + 0.5, y + 0.5, cx, cy, hx, hy, radius));
    }
  }

  if (sigma > 0) {
    const boxes = boxesForGauss(sigma, 3);
    for (let pass = 0; pass < 3; pass += 1) {
      const r = (boxes[pass] - 1) >> 1;
      if (r <= 0) {
        continue;
      }
      boxBlurHorizontal(buf, tmp, side, r);
      boxBlurVertical(tmp, buf, side, r);
    }
  }

  const slice: Shadow9Slice = { buf, side, pad, half };
  shadowSliceCache.set(key, slice);
  return slice;
}

export function sampleShadow9Slice(
  slice: Shadow9Slice,
  px: number,
  py: number,
  rx: number,
  ry: number,
  rw: number,
  rh: number,
): number {
  const { buf, side, pad, half } = slice;
  const dxL = px - rx;
  const dxR = rx + rw - px;
  if (dxL < -pad || dxR < -pad) {
    return 0;
  }

  const dyT = py - ry;
  const dyB = ry + rh - py;
  if (dyT < -pad || dyB < -pad) {
    return 0;
  }

  const innerCorner = half - pad;
  const sx = dxL < innerCorner ? dxL + pad : dxR < innerCorner ? side - pad - dxR : half;
  const sy = dyT < innerCorner ? dyT + pad : dyB < innerCorner ? side - pad - dyB : half;

  const fx = sx - 0.5;
  const fy = sy - 0.5;
  const x0 = Math.max(0, Math.min(side - 2, fx | 0));
  const y0 = Math.max(0, Math.min(side - 2, fy | 0));
  const tx = clamp01(fx - x0);
  const ty = clamp01(fy - y0);
  const i00 = y0 * side + x0;
  const v0 = buf[i00] + (buf[i00 + 1] - buf[i00]) * tx;
  const v1 = buf[i00 + side] + (buf[i00 + side + 1] - buf[i00 + side]) * tx;
  return v0 + (v1 - v0) * ty;
}
