import {
  cardBorderRadius,
  cardBorderWidth,
  cardPadding,
  codeLineHeight,
  editorFontSize,
  editorPadding,
} from "@sourceshot/core";
import type { CodeLine } from "./code-lines.ts";
import { codeFontFamily } from "./fonts.ts";
import { grainTileSize } from "./grain.ts";
import type { Layout } from "./layout-metrics.ts";
import type { LinearGradientSpec, RadialGlowSpec, ThemePaint } from "./theme-paint.ts";

export type DirectSvgInput = {
  lines: readonly CodeLine[];
  layout: Layout;
  paint: ThemePaint;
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
  const stops = grad.stops
    .map(
      (s) =>
        `<stop offset="${fmt(s.pos * 100)}%" stop-color="rgb(${Math.round(s.r)},${Math.round(s.g)},${Math.round(s.b)})" stop-opacity="${Number(s.a.toFixed(4))}"/>`,
    )
    .join("");
  return `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${fmt(x1)}" y1="${fmt(y1)}" x2="${fmt(x2)}" y2="${fmt(y2)}">${stops}</linearGradient>`;
}

function buildRadialGlowDef(
  id: string,
  glow: RadialGlowSpec,
  x: number,
  y: number,
  width: number,
  height: number,
): string {
  const cx = x + glow.px * width;
  const cy = y + glow.py * height;
  const rx = Math.max(glow.px * width, (1 - glow.px) * width);
  const ry = Math.max(glow.py * height, (1 - glow.py) * height);
  const r = Math.hypot(rx, ry);
  const rgb = `rgb(${Math.round(glow.r)},${Math.round(glow.g)},${Math.round(glow.b)})`;
  const alpha = Number(glow.strength.toFixed(4));
  const stops =
    glow.from > 0
      ? `<stop offset="0%" stop-color="${rgb}" stop-opacity="${alpha}"/><stop offset="${fmt(glow.from * 100)}%" stop-color="${rgb}" stop-opacity="${alpha}"/><stop offset="${fmt(glow.to * 100)}%" stop-color="${rgb}" stop-opacity="0"/>`
      : `<stop offset="0%" stop-color="${rgb}" stop-opacity="${alpha}"/><stop offset="${fmt(glow.to * 100)}%" stop-color="${rgb}" stop-opacity="0"/>`;
  return `<radialGradient id="${id}" gradientUnits="userSpaceOnUse" cx="${fmt(cx)}" cy="${fmt(cy)}" r="${fmt(r)}">${stops}</radialGradient>`;
}

/**
 * Generates a compact, standalone vector SVG of the SourceShot snapshot directly from
 * layout & theme paint metrics (no Satori required, ~0.5 ms for 200 lines).
 */
export function buildSnapshotSvg({
  lines,
  layout,
  paint,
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

  const defs: string[] = [
    buildLinearGradientDef("ss-frame-base", paint.frameBase, 0, 0, W, H),
    ...paint.frameGlows.map((glow, i) => buildRadialGlowDef(`ss-fg-${i}`, glow, 0, 0, W, H)),
    buildLinearGradientDef("ss-card-border", paint.cardBorder, cardX, cardY, cardW, cardH),
    buildLinearGradientDef("ss-card-fill", paint.cardFill, innerX, innerY, innerW, innerH),
    ...paint.cardGlows.map((glow, i) =>
      buildRadialGlowDef(`ss-cg-${i}`, glow, innerX, innerY, innerW, innerH),
    ),
    buildLinearGradientDef("ss-ov-lin", paint.cardOverlayLinear, innerX, innerY, innerW, innerH),
    buildRadialGlowDef("ss-ov-rad", paint.cardOverlayRadial, innerX, innerY, innerW, innerH),
    `<clipPath id="ss-card-clip"><rect x="${fmt(innerX)}" y="${fmt(innerY)}" width="${fmt(innerW)}" height="${fmt(innerH)}" rx="${innerR}" ry="${innerR}"/></clipPath>`,
    `<mask id="ss-shadow-mask" maskUnits="userSpaceOnUse"><rect x="0" y="0" width="${W}" height="${H}" fill="#fff"/><rect x="${fmt(cardX)}" y="${fmt(cardY)}" width="${fmt(cardW)}" height="${fmt(cardH)}" rx="${cardBorderRadius}" ry="${cardBorderRadius}" fill="#000"/></mask>`,
    ...paint.shadows.map(
      (s, i) =>
        `<filter id="ss-sh-${i}" filterUnits="userSpaceOnUse" x="0" y="0" width="${W}" height="${H}"><feGaussianBlur stdDeviation="${s.sigma}" result="b"/><feFlood flood-color="${rgbaCss(s.r, s.g, s.b, s.a)}" result="f"/><feComposite in="f" in2="b" operator="in"/></filter>`,
    ),
  ];

  if (grainTileUri && grainStrength > 0) {
    defs.push(
      `<pattern id="ss-grain" width="${grainTileSize}" height="${grainTileSize}" patternUnits="userSpaceOnUse"><image href="${grainTileUri}" width="${grainTileSize}" height="${grainTileSize}"/></pattern>`,
    );
  }

  const parts: string[] = [
    `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg">`,
    `<defs>${defs.join("")}</defs>`,
    `<rect width="${W}" height="${H}" fill="url(#ss-frame-base)"/>`,
    ...paint.frameGlows.map((_, i) => `<rect width="${W}" height="${H}" fill="url(#ss-fg-${i})"/>`),
  ];

  if (grainTileUri && grainStrength > 0) {
    parts.push(
      `<rect width="${W}" height="${H}" fill="url(#ss-grain)" opacity="${Number((paint.grainOpacity * grainStrength).toFixed(4))}"/>`,
    );
  }

  for (let i = 0; i < paint.shadows.length; i += 1) {
    const s = paint.shadows[i];
    parts.push(
      `<g mask="url(#ss-shadow-mask)" filter="url(#ss-sh-${i})"><rect x="${fmt(cardX + s.dx)}" y="${fmt(cardY + s.dy)}" width="${fmt(cardW)}" height="${fmt(cardH)}" rx="${cardBorderRadius}" ry="${cardBorderRadius}" fill="#fff"/></g>`,
    );
  }

  parts.push(
    `<rect x="${fmt(cardX)}" y="${fmt(cardY)}" width="${fmt(cardW)}" height="${fmt(cardH)}" rx="${cardBorderRadius}" ry="${cardBorderRadius}" fill="url(#ss-card-border)"/>`,
    `<rect x="${fmt(innerX)}" y="${fmt(innerY)}" width="${fmt(innerW)}" height="${fmt(innerH)}" rx="${innerR}" ry="${innerR}" fill="${rgbaCss(paint.cardFillTint.r, paint.cardFillTint.g, paint.cardFillTint.b, 1)}"/>`,
    `<rect x="${fmt(innerX)}" y="${fmt(innerY)}" width="${fmt(innerW)}" height="${fmt(innerH)}" rx="${innerR}" ry="${innerR}" fill="url(#ss-card-fill)"/>`,
    ...paint.cardGlows.map(
      (_, i) =>
        `<rect x="${fmt(innerX)}" y="${fmt(innerY)}" width="${fmt(innerW)}" height="${fmt(innerH)}" rx="${innerR}" ry="${innerR}" fill="url(#ss-cg-${i})"/>`,
    ),
    `<g opacity="${Number(paint.cardOverlayOpacity.toFixed(4))}">`,
    `<rect x="${fmt(innerX)}" y="${fmt(innerY)}" width="${fmt(innerW)}" height="${fmt(innerH)}" rx="${innerR}" ry="${innerR}" fill="url(#ss-ov-lin)"/>`,
    `<rect x="${fmt(innerX)}" y="${fmt(innerY)}" width="${fmt(innerW)}" height="${fmt(innerH)}" rx="${innerR}" ry="${innerR}" fill="url(#ss-ov-rad)"/>`,
    `</g>`,
    `<rect x="${fmt(innerX + 0.5)}" y="${fmt(innerY + 0.5)}" width="${fmt(Math.max(0, innerW - 1))}" height="${fmt(Math.max(0, innerH - 1))}" rx="${Math.max(0, innerR - 0.5)}" ry="${Math.max(0, innerR - 0.5)}" fill="none" stroke="${rgbaCss(paint.cardHairline.r, paint.cardHairline.g, paint.cardHairline.b, paint.cardHairline.a)}" stroke-width="1"/>`,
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
