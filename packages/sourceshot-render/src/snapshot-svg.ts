import {
  type GradientStop,
  type LinearGradientSpec,
  type RadialGradientSpec,
  cardBorderRadius,
  cardBorderWidth,
  cardPadding,
  codeLineHeight,
  createBackdropGrid,
  editorFontSize,
  editorPadding,
  paneInset,
  paneShade,
  renderGlassPixels,
} from "@sourceshot/core";
import type { CodeLine } from "./code-lines.ts";
import { codeFontFamily } from "./fonts.ts";
import { grainTileSize } from "./grain.ts";
import type { Layout } from "./layout-metrics.ts";
import { encodeRgbaToPng } from "./png-encode.ts";
import { type ThemePaint, frostBlur, frostMargin } from "./theme-paint.ts";

export type DirectSvgInput = {
  lines: readonly CodeLine[];
  layout: Layout;
  paint: ThemePaint;
  /** Device pixels per CSS pixel of the glass rim, which is the one part that is not vector. */
  scale: number;
  grainStrength: number;
  grainTileUri?: string;
};

function fmt(value: number): string {
  return Number(value.toFixed(3)).toString();
}

function rgbaCss(r: number, g: number, b: number, a: number): string {
  return `rgba(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)}, ${Number(a.toFixed(4))})`;
}

function escapeXml(text: string): string {
  return text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}

function sanitizeXmlText(text: string): string {
  let cleaned = "";
  for (let i = 0; i < text.length;) {
    const cp = text.codePointAt(i) ?? 0;
    const step = cp > 0xffff ? 2 : 1;
    if (
      cp === 0x09 ||
      cp === 0x0a ||
      cp === 0x0d ||
      (cp >= 0x20 && cp <= 0xd7ff) ||
      (cp >= 0xe000 && cp <= 0xfffd) ||
      (cp >= 0x10000 && cp <= 0x10ffff)
    ) {
      cleaned += text.slice(i, i + step);
    }
    i += step;
  }
  return escapeXml(cleaned);
}

function buildStops(stops: readonly GradientStop[]): string {
  return stops
    .map(
      (s) =>
        `<stop offset="${fmt(s.pos * 100)}%" stop-color="rgb(${Math.round(s.r)},${Math.round(s.g)},${Math.round(s.b)})" stop-opacity="${Number(s.a.toFixed(4))}"/>`,
    )
    .join("");
}

function buildLinearGradientDef(
  id: string,
  grad: LinearGradientSpec,
  x: number,
  y: number,
  width: number,
  height: number,
): string {
  const halfLen = (Math.abs(width * grad.dx) + Math.abs(height * grad.dy)) * 0.5;
  const cx = x + width * 0.5;
  const cy = y + height * 0.5;
  const x1 = cx - grad.dx * halfLen;
  const y1 = cy - grad.dy * halfLen;
  const x2 = cx + grad.dx * halfLen;
  const y2 = cy + grad.dy * halfLen;
  return `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${fmt(x1)}" y1="${fmt(y1)}" x2="${fmt(x2)}" y2="${fmt(y2)}">${buildStops(grad.stops)}</linearGradient>`;
}

function buildRadialGradientDef(
  id: string,
  { px, py, stops }: RadialGradientSpec,
  x: number,
  y: number,
  width: number,
  height: number,
): string {
  const cx = px * width;
  const cy = py * height;
  const r = Math.hypot(Math.max(cx, width - cx), Math.max(cy, height - cy));
  return `<radialGradient id="${id}" gradientUnits="userSpaceOnUse" cx="${fmt(x + cx)}" cy="${fmt(y + cy)}" r="${fmt(r)}">${buildStops(stops)}</radialGradient>`;
}

/** An unclosed `<rect`, so callers can add their own paint attributes. */
function roundedRect(x: number, y: number, width: number, height: number, radius: number): string {
  return `<rect x="${fmt(x)}" y="${fmt(y)}" width="${fmt(width)}" height="${fmt(height)}" rx="${fmt(radius)}"`;
}

/** A box of the given size centred in the frame. */
function scaledBox(frameW: number, frameH: number, width: number, height: number) {
  return [(frameW - width) * 0.5, (frameH - height) * 0.5, width, height] as const;
}

function buildFilterDef(id: string, primitives: string, width: number, height: number): string {
  return `<filter id="${id}" filterUnits="userSpaceOnUse" x="0" y="0" width="${width}" height="${height}" color-interpolation-filters="sRGB">${primitives}</filter>`;
}

function buildBlur(sigma: number): string {
  return `<feGaussianBlur stdDeviation="${sigma}"/>`;
}

/** CSS `saturate()` then `brightness()`. */
function buildGlassFilter(saturation: number, brightness: number): string {
  const weights = [0.213, 0.715, 0.072];
  // Spelled out because resvg caps `type="saturate"` at 1, which would drop the boost.
  const matrix = weights.map((_, row) =>
    weights
      .map((weight, column) => weight * (1 - saturation) + (row === column ? saturation : 0))
      .map(fmt)
      .concat("0 0")
      .join(" "),
  );
  const slopes = ["R", "G", "B"].map(
    (channel) => `<feFunc${channel} type="linear" slope="${fmt(brightness)}"/>`,
  );
  return `<feColorMatrix type="matrix" values="${matrix.join(" ")} 0 0 0 1 0"/><feComponentTransfer>${slopes.join("")}</feComponentTransfer>`;
}

/**
 * Generates a standalone SVG of the SourceShot snapshot directly from layout & theme paint
 * metrics. SVG cannot bend a backdrop, so the glass rim is embedded as an image.
 */
export function buildSnapshotSvg({
  lines,
  layout,
  paint,
  scale,
  grainStrength,
  grainTileUri,
}: DirectSvgInput): string {
  const { width: W, height: H, cardWidth: cardW, cardHeight: cardH } = layout;
  const cardX = (W - cardW) * 0.5;
  const cardY = (H - cardH) * 0.5;
  const innerX = cardX + cardBorderWidth;
  const innerY = cardY + cardBorderWidth;
  const innerW = Math.max(1, cardW - cardBorderWidth * 2);
  const innerH = Math.max(1, cardH - cardBorderWidth * 2);
  const innerR = Math.max(0, cardBorderRadius - cardBorderWidth);

  // The pane shows the frame's backdrop, fitted to a box around the card.
  const frost = scaledBox(W, H, cardW + frostMargin * 2, cardH + frostMargin * 2);
  const cardRect = roundedRect(cardX, cardY, cardW, cardH, cardBorderRadius);
  // Reaches 1px under the rim, so no seam shows between them.
  const paneEdge = paneInset - 1;
  const paneShape = [
    cardX + paneEdge,
    cardY + paneEdge,
    cardW - paneEdge * 2,
    cardH - paneEdge * 2,
    cardBorderRadius - paneEdge,
  ] as const;
  const rim = renderGlassPixels({
    theme: paint.theme,
    width: cardW,
    height: cardH,
    scale,
    backdrop: createBackdropGrid(paint.backdrop, W, H),
    x: cardX,
    y: cardY,
  });
  const rimPng = encodeRgbaToPng(rim.pixels, rim.width, rim.height);
  const backdropDefs = (id: string, x: number, y: number, width: number, height: number) => [
    buildLinearGradientDef(`${id}-base`, paint.backdrop.base, x, y, width, height),
    ...paint.backdrop.folds.map((fold, i) =>
      buildRadialGradientDef(`${id}-${i}`, fold, x, y, width, height),
    ),
  ];
  const backdropIds = (id: string) => [
    `${id}-base`,
    ...paint.backdrop.folds.map((_, i) => `${id}-${i}`),
  ];

  const shadeReach = paneShade.falloff[paneShade.falloff.length - 1][0];
  const shadeDefs = paint.paneShades.map(({ side, r, g, b, a }) => {
    const from = side === "top" ? cardY + paneInset : cardY + cardH - paneInset;
    const to = from + (side === "top" ? shadeReach : -shadeReach);
    const stops = paneShade.falloff.map(([at, strength]) => ({
      pos: at / shadeReach,
      r,
      g,
      b,
      a: a * strength,
    }));
    return `<linearGradient id="ss-shade-${side}" gradientUnits="userSpaceOnUse" x1="0" y1="${fmt(from)}" x2="0" y2="${fmt(to)}">${buildStops(stops)}</linearGradient>`;
  });

  const defs: string[] = [
    ...backdropDefs("ss-frame", 0, 0, W, H),
    ...backdropDefs("ss-frost", ...frost),
    buildLinearGradientDef("ss-pane", paint.pane, cardX, cardY, cardW, cardH),
    buildRadialGradientDef("ss-sheen", paint.paneSheen, cardX, cardY, cardW, cardH),
    buildFilterDef(
      "ss-frost-filter",
      buildBlur(frostBlur) + buildGlassFilter(paint.paneSaturation, paint.paneBrightness),
      W,
      H,
    ),
    ...shadeDefs,
    `<clipPath id="ss-pane-clip">${roundedRect(...paneShape)}/></clipPath>`,
    `<clipPath id="ss-card-clip">${roundedRect(innerX, innerY, innerW, innerH, innerR)}/></clipPath>`,
    `<mask id="ss-shadow-mask" maskUnits="userSpaceOnUse" x="0" y="0" width="${W}" height="${H}"><rect width="${W}" height="${H}" fill="#fff"/>${cardRect} fill="#000"/></mask>`,
    ...paint.shadows.map((s, i) => buildFilterDef(`ss-sh-${i}`, buildBlur(s.sigma), W, H)),
  ];

  if (grainTileUri && grainStrength > 0) {
    defs.push(
      `<pattern id="ss-grain" width="${grainTileSize}" height="${grainTileSize}" patternUnits="userSpaceOnUse"><image href="${grainTileUri}" width="${grainTileSize}" height="${grainTileSize}"/></pattern>`,
    );
  }

  const parts: string[] = [
    `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg">`,
    `<defs>${defs.join("")}</defs>`,
    ...backdropIds("ss-frame").map((id) => `<rect width="${W}" height="${H}" fill="url(#${id})"/>`),
  ];

  if (grainTileUri && grainStrength > 0) {
    parts.push(
      `<rect width="${W}" height="${H}" fill="url(#ss-grain)" opacity="${Number((paint.grainOpacity * grainStrength).toFixed(4))}"/>`,
    );
  }

  parts.push(
    `<g mask="url(#ss-shadow-mask)">`,
    ...paint.shadows.map(
      (s, i) =>
        `${roundedRect(cardX + s.dx, cardY + s.dy, cardW, cardH, cardBorderRadius)} fill="${rgbaCss(s.r, s.g, s.b, s.a)}" filter="url(#ss-sh-${i})"/>`,
    ),
    `</g>`,
    `<g clip-path="url(#ss-pane-clip)">`,
    `<g filter="url(#ss-frost-filter)">`,
    ...backdropIds("ss-frost").map((id) => `${roundedRect(...frost, 0)} fill="url(#${id})"/>`),
    `</g>`,
    ...["ss-pane", "ss-sheen", ...paint.paneShades.map(({ side }) => `ss-shade-${side}`)].map(
      (id) => `${cardRect} fill="url(#${id})"/>`,
    ),
    `</g>`,
    `<image x="${fmt(cardX)}" y="${fmt(cardY)}" width="${fmt(cardW)}" height="${fmt(cardH)}" preserveAspectRatio="none" href="data:image/png;base64,${rimPng.toString("base64")}"/>`,
  );

  const codeLeft = innerX + cardPadding + editorPadding;
  const codeTop = innerY + cardPadding + editorPadding;
  const textLines: string[] = [];

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    if (line.spans.length === 0) {
      continue;
    }
    const y = fmt(codeTop + i * codeLineHeight + 16);
    const tspans = line.spans
      .map((span) => {
        let attrs = `fill="${span.color}"`;
        if (span.bold) attrs += ' font-weight="700"';
        if (span.italic) attrs += ' font-style="italic"';
        return `<tspan ${attrs}>${sanitizeXmlText(span.text)}</tspan>`;
      })
      .join("");
    textLines.push(`<text x="${fmt(codeLeft)}" y="${y}" xml:space="preserve">${tspans}</text>`);
  }

  parts.push(
    `<g clip-path="url(#ss-card-clip)" font-family="${codeFontFamily}, monospace" font-size="${editorFontSize}" fill="${paint.codeForeground}">${textLines.join("")}</g>`,
    `</svg>`,
  );

  return parts.join("");
}
