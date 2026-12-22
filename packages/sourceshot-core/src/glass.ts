import { type ColorGrid, sampleGridChannel } from "./color-grid.ts";
import { parseColor } from "./color.ts";
import { cardBorderRadius } from "./snapshot-metrics.ts";
import { type AppTheme, getTheme } from "./theme-definitions.ts";

/**
 * The bevelled rim of a piece of glass, as a function of the pixel. The CLI and VS Code composite it
 * straight into the PNG and the website paints it on a canvas, so there is one model to tune.
 *
 * What makes it read as glass rather than as a frame:
 * - The bevel bends the backdrop. It samples the scene behind the card, further in the steeper
 *   the glass is, so folds of colour visibly kink where they pass under the edge.
 * - Red bends less than blue, which leaves a trace of a spectrum wherever the scene has contrast.
 * - A thin dark line runs around the outside, where the glass sends the light elsewhere.
 * - Highlights are crisp-sided and taper off as the edge turns away from the light. An even
 *   outline looks drawn, and soft shading across the bevel looks like rubber.
 */

/** Width of the card's bevel, which ends where the frosted pane begins. */
export const paneInset = 14;

/** Direction towards the light, up and to the left. */
const lightX = -0.52;
const lightY = -0.854;

/*
 * Sizes below are for a bevel as wide as the card's. Narrower ones scale them down.
 */

/** How far the outermost edge bends the scene, and how much further blue goes than green. */
const bend = 110;
const dispersion = 0.18;

/** The glass's own colour, and what it does to the scene seen through it. */
const tintAmount = 0.1;
const saturation = 1.2;
const brightness = 1.04;

const darkLine = { width: 1.2, alpha: 0.42 };
const outline = { width: 0.8, alpha: 0.55 };
const innerStroke = { width: 1.1, alpha: 0.5 };
const highlight = { center: 4.6, width: 3.2, alpha: 0.95 };
/** Light leaving through the corner opposite the light source. */
const hotSpot = { radius: 17, alpha: 0.55 };

/**
 * Shading just inside the pane: dark under the lit edge, bright where the light gathers.
 * `falloff` lists strengths at distances from the pane's edge, and ends
 * where the code starts so that it cannot cost any contrast.
 */
export const paneShade = {
  dark: 0.24,
  light: 0.19,
  falloff: [
    [0, 1],
    [5, 0.6],
    [10, 0.35],
    [16, 0.17],
    [24, 0.05],
    [34, 0],
  ],
} as const;

export type GlassInput = {
  theme: AppTheme;
  width: number;
  height: number;
  /** Corner radius and bevel width. The card's when left out. */
  radius?: number;
  bevel?: number;
  /** Device pixels per CSS pixel, for antialiasing. */
  scale: number;
  /** The scene behind the glass, and where the glass sits in it. */
  backdrop: ColorGrid;
  x: number;
  y: number;
};

/** Writes the premultiplied rim [r,g,b,a] at a point of the glass, `a` running from 0 to 1. */
export type GlassPainter = (x: number, y: number, out: Float32Array) => void;

function clamp01(value: number): number {
  return value < 0 ? 0 : value > 1 ? 1 : value;
}

function smoothstep(from: number, to: number, value: number): number {
  const t = clamp01((value - from) / (to - from));
  return t * t * (3 - 2 * t);
}

function clampByte(value: number): number {
  return value < 0 ? 0 : value > 255 ? 255 : value;
}

export function createGlassPainter({
  theme,
  width,
  height,
  radius: cornerRadius = cardBorderRadius,
  bevel: bevelWidth = paneInset,
  scale,
  backdrop,
  x: left,
  y: top,
}: GlassInput): GlassPainter {
  const { variables } = getTheme(theme);
  const light = parseColor(variables["--glass-light"]);
  const dark = parseColor(variables["--glass-dark"]);
  const tint = parseColor(variables["--code-container-bg"]);
  const halfW = width * 0.5;
  const halfH = height * 0.5;
  const radius = Math.min(cornerRadius, halfW, halfH);

  const size = bevelWidth / paneInset;
  const barCenter = highlight.center * size;
  const barWidth = highlight.width * size;
  const hotRadius = hotSpot.radius * size;
  const hotCorner = radius * 0.42;
  // Lines cannot get thinner with the bevel, so they fade instead. Small glass often sits inside
  // other glass, where every line at full strength adds up to a stack of rings.
  const lineStrength = 0.35 + 0.65 * Math.min(1, size);
  const strokeStrength = smoothstep(0.6, 1, size);

  /** Coverage of a line `size` wide whose middle is `distance` away. */
  const line = (distance: number, size: number) =>
    Math.min(clamp01((size * 0.5 - Math.abs(distance)) * scale + 0.5), size * scale);

  const over = (out: Float32Array, { r, g, b }: typeof light, alpha: number) => {
    if (alpha <= 0) {
      return;
    }
    const inv = 1 - alpha;
    out[0] = r * alpha + out[0] * inv;
    out[1] = g * alpha + out[1] * inv;
    out[2] = b * alpha + out[2] * inv;
    out[3] = alpha + out[3] * inv;
  };

  return (x, y, out) => {
    out[0] = out[1] = out[2] = out[3] = 0;

    // Depth below the outline, and the outward direction of the nearest edge.
    const px = x - halfW;
    const py = y - halfH;
    const qx = Math.abs(px) - (halfW - radius);
    const qy = Math.abs(py) - (halfH - radius);
    let depth: number;
    let nx = 0;
    let ny = 0;
    if (qx > 0 && qy > 0) {
      const length = Math.sqrt(qx * qx + qy * qy);
      depth = radius - length;
      nx = (px < 0 ? -qx : qx) / length;
      ny = (py < 0 ? -qy : qy) / length;
    } else if (qx > qy) {
      depth = radius - qx;
      nx = px < 0 ? -1 : 1;
    } else {
      depth = radius - qy;
      ny = py < 0 ? -1 : 1;
    }

    const coverage = clamp01(depth * scale + 0.5);
    if (coverage <= 0 || depth > bevelWidth + innerStroke.width) {
      return;
    }

    const bevel = 1 - clamp01((depth - bevelWidth) * scale + 0.5);
    if (bevel > 0) {
      // Steepest at the outline and flat where it meets the pane.
      const slope = 1 - clamp01(depth / bevelWidth);
      const shift = slope * slope * bend * size;
      const sample = (channel: number, amount: number) =>
        sampleGridChannel(
          backdrop,
          left + x - nx * shift * amount,
          top + y - ny * shift * amount,
          channel,
        );
      const r = sample(0, 1 - dispersion);
      const g = sample(1, 1);
      const b = sample(2, 1 + dispersion);
      const grey = 0.213 * r + 0.715 * g + 0.072 * b;
      const through = (value: number, own: number) => {
        const saturated = grey + (value - grey) * saturation;
        return clampByte((saturated + (own - saturated) * tintAmount) * brightness) * bevel;
      };
      out[0] = through(r, tint.r);
      out[1] = through(g, tint.g);
      out[2] = through(b, tint.b);
      out[3] = bevel;
    }

    /** 1 where the edge faces the light, -1 where it faces away. */
    const facing = nx * lightX + ny * lightY;
    /** Progress from the lit end of the glass to the far one, mostly along its width. */
    const along = (x / width) * 0.75 + (y / height) * 0.25;

    const darkCoverage = clamp01((darkLine.width - depth) * scale + 0.5);
    over(
      out,
      dark,
      darkCoverage * darkLine.alpha * lineStrength * (0.55 + 0.45 * Math.max(0, facing)),
    );

    // One highlight wraps the lit corner, a fainter one the corner where the light leaves.
    const near = smoothstep(0.5, 1, facing) * (1 - 0.85 * smoothstep(0.3, 0.72, along));
    if (near > 0) {
      const thickness = barWidth * Math.min(1, near * 1.6);
      over(
        out,
        light,
        line(depth - barCenter, thickness) * highlight.alpha * Math.min(1, near * 1.5),
      );
    }
    const far = smoothstep(0.5, 1, -facing) * (0.15 + 0.85 * smoothstep(0.3, 0.8, along));
    if (far > 0) {
      const thickness = barWidth * 0.8 * Math.min(1, far * 1.6);
      over(
        out,
        light,
        line(depth - barCenter * 0.8, thickness) * highlight.alpha * 0.9 * Math.min(1, far * 1.5),
      );
    }

    over(
      out,
      light,
      clamp01((outline.width - depth) * scale + 0.5) *
        outline.alpha *
        lineStrength *
        (0.25 + 0.75 * facing * facing),
    );
    over(
      out,
      light,
      line(depth - bevelWidth, innerStroke.width) *
        innerStroke.alpha *
        strokeStrength *
        (0.35 + 0.65 * Math.abs(facing)),
    );

    if (bevel > 0) {
      const hx = x - (width - hotCorner);
      const hy = y - (height - hotCorner);
      const distance = (hx * hx + hy * hy) / (hotRadius * hotRadius);
      if (distance < 6) {
        over(out, light, bevel * hotSpot.alpha * Math.exp(-distance));
      }
    }

    if (coverage < 1) {
      out[0] *= coverage;
      out[1] *= coverage;
      out[2] *= coverage;
      out[3] *= coverage;
    }
  };
}

/** The rim as straight-alpha RGBA pixels, for canvases and embedded images. */
export function renderGlassPixels(input: GlassInput) {
  const { width, height, scale, radius = cardBorderRadius, bevel = paneInset } = input;
  const paint = createGlassPainter(input);
  const pixelWidth = Math.max(1, Math.round(width * scale));
  const pixelHeight = Math.max(1, Math.round(height * scale));
  const pixels = new Uint8ClampedArray(pixelWidth * pixelHeight * 4);
  const color = new Float32Array(4);
  // Every row clear of the corners only needs its two ends.
  const side = Math.ceil((bevel + 2) * scale);
  const corner = Math.ceil((Math.max(radius, bevel) + 2) * scale);

  for (let py = 0; py < pixelHeight; py += 1) {
    const inCorner = py < corner || py >= pixelHeight - corner;
    for (let px = 0; px < pixelWidth; px += 1) {
      if (!inCorner && px === side && pixelWidth > side * 2) {
        px = pixelWidth - side;
      }
      paint(((px + 0.5) * width) / pixelWidth, ((py + 0.5) * height) / pixelHeight, color);
      const alpha = color[3];
      if (alpha > 0) {
        const offset = (py * pixelWidth + px) * 4;
        pixels[offset] = color[0] / alpha;
        pixels[offset + 1] = color[1] / alpha;
        pixels[offset + 2] = color[2] / alpha;
        pixels[offset + 3] = alpha * 255;
      }
    }
  }

  return { pixels, width: pixelWidth, height: pixelHeight };
}
