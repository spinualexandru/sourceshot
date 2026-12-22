import {
  type AppTheme,
  type BackdropGradients,
  type LinearGradientSpec,
  type RadialGradientSpec,
  type Rgba,
  getBackdropGradients,
  getTheme,
  makeLinearGradient,
  makeStop,
  paneShade,
  parseColor,
} from "@sourceshot/core";

export type ShadowSpec = {
  dx: number;
  dy: number;
  sigma: number;
  r: number;
  g: number;
  b: number;
  a: number;
};

/** Shading that fades inwards from the pane's top or bottom edge, following `paneShade.falloff`. */
export type PaneShadeSpec = Rgba & { side: "top" | "bottom" };

export type ThemePaint = {
  theme: AppTheme;
  backdrop: BackdropGradients;
  grainOpacity: number;
  /** `saturate()` and `brightness()` of the frosted backdrop behind the code. It pushes the colours away from the
   * text's lightness, so the pane can stay see-through where a heavy tint would be needed. */
  paneSaturation: number;
  paneBrightness: number;
  /** Tint of the frosted pane behind the code, inside the glass rim. */
  pane: LinearGradientSpec;
  paneSheen: RadialGradientSpec;
  paneShades: readonly PaneShadeSpec[];
  /** Outer drop shadows, back to front. */
  shadows: readonly ShadowSpec[];
  codeForeground: string;
};

/**
 * Geometry of the frosted pane in CSS pixels. `code-card.css` paints the same numbers, so change
 * both. The glass rim around it is core's `glass.ts`, which every renderer shares.
 *
 * Gaussian radius of the frosting, and how far past the card its backdrop is painted.
 */
export const frostBlur = 40;
export const frostMargin = 96;

function clamp01(value: number): number {
  return value < 0 ? 0 : value > 1 ? 1 : value;
}

const themePaintCache = new Map<AppTheme, ThemePaint>();

/**
 * Resolves a theme's CSS custom properties into structured numeric paint parameters
 * matching the website's `style.css` and `code-card.css` without CSS string parsing.
 */
export function resolveThemePaint(theme: AppTheme): ThemePaint {
  const cached = themePaintCache.get(theme);
  if (cached) {
    return cached;
  }

  const { variables } = getTheme(theme);
  const light = Number.parseFloat(variables["--glass-reflex-light"]);
  const dark = Number.parseFloat(variables["--glass-reflex-dark"]);
  const pct = (value: string) => Number.parseFloat(value);

  const glassLight = variables["--glass-light"];
  const glassDark = variables["--glass-dark"];

  const rgba = (hex: string, alphaPercent: number) => {
    const c = parseColor(hex);
    return { r: c.r, g: c.g, b: c.b, a: clamp01((alphaPercent / 100) * c.a) };
  };

  const paint: ThemePaint = {
    theme,
    backdrop: getBackdropGradients(theme),
    grainOpacity: Number.parseFloat(variables["--bg-noise-opacity"]),
    paneSaturation: 0.5 + pct(variables["--glass-saturation"]) / 200,
    paneBrightness: Number.parseFloat(variables["--glass-pane-brightness"]),
    pane: makeLinearGradient(145, [
      makeStop(0, variables["--code-container-bg"], pct(variables["--code-container-fill-start"])),
      makeStop(1, variables["--code-container-bg"], pct(variables["--code-container-fill-mid"])),
    ]),
    paneSheen: {
      px: 0.12,
      py: 0,
      stops: [
        makeStop(0, glassLight, light * pct(variables["--code-container-top-reflex"])),
        makeStop(0.62, glassLight, 0),
      ],
    },
    shadows: [
      // Broad ambient shadow, then a tighter one that seats the card, then the contact line.
      { dx: 0, dy: 28, sigma: 30, ...rgba(glassDark, dark * 20) },
      { dx: 0, dy: 8, sigma: 9, ...rgba(glassDark, dark * 10) },
      { dx: 0, dy: 1, sigma: 1.5, ...rgba(glassDark, dark * 10) },
    ],
    paneShades: [
      { side: "top", ...rgba(glassDark, paneShade.dark * 100) },
      { side: "bottom", ...rgba(glassLight, paneShade.light * 100) },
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

/** CSS `saturate()` then `brightness()` on the colour in `out`, using the filter spec's weights. */
export function applyGlassFilter(out: Float32Array, saturation: number, brightness: number): void {
  const grey = (0.213 * out[0] + 0.715 * out[1] + 0.072 * out[2]) * (1 - saturation);
  for (let i = 0; i < 3; i += 1) {
    // Browsers clamp between the two filters, so do the same.
    const saturated = Math.min(255, Math.max(0, grey + out[i] * saturation));
    out[i] = Math.min(255, saturated * brightness);
  }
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

/** Bilinear lookup at patch coordinates measured from its top-left corner. */
function samplePatch({ buf, side }: Shadow9Slice, sx: number, sy: number): number {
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

export function sampleShadow9Slice(
  slice: Shadow9Slice,
  px: number,
  py: number,
  rx: number,
  ry: number,
  rw: number,
  rh: number,
): number {
  const { pad, half } = slice;
  const dxL = px - rx;
  const dxR = rx + rw - px;
  const dyT = py - ry;
  const dyB = ry + rh - py;
  if (dxL < -pad || dxR < -pad || dyT < -pad || dyB < -pad) {
    return 0;
  }

  // The patch is symmetric, so only the distance to the nearer edge of each axis matters.
  const nearX = Math.min(half, Math.min(dxL, dxR) + pad);
  const nearY = Math.min(half, Math.min(dyT, dyB) + pad);
  const farX = Math.min(half, Math.max(dxL, dxR) + pad);
  const farY = Math.min(half, Math.max(dyT, dyB) + pad);
  const near = samplePatch(slice, nearX, nearY);
  if (farX === half && farY === half) {
    return near;
  }

  // A card smaller than the blur's reach feels both of its opposite edges at once. Blurring is
  // linear, so each far edge takes away exactly what it would remove on its own.
  const lossY =
    farY === half ? 0 : samplePatch(slice, nearX, half) - samplePatch(slice, nearX, farY);
  const lossX =
    farX === half ? 0 : samplePatch(slice, half, nearY) - samplePatch(slice, farX, nearY);
  return Math.max(0, near - lossX - lossY);
}
