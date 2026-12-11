import type { FontStyleId } from "./fonts.ts";

export type SvgRasterizer = (svg: string, zoom?: number) => Promise<Uint8Array> | Uint8Array;

export type RasterizedPixels = {
  pixels: Uint8Array;
  width: number;
  height: number;
};

/**
 * Low-level raw-RGBA SVG rasterizer used by the fast compositor for tiny auxiliary
 * surfaces (the 90×90 film grain tile and compact unique-glyph atlases).
 */
export type RawSvgRasterizer = (
  svg: string,
  options?: {
    zoom?: number;
    fontStyleIds?: readonly FontStyleId[];
  },
) => Promise<RasterizedPixels> | RasterizedPixels;

/**
 * The website's film grain is an feTurbulence SVG at `mix-blend-mode: overlay`.
 * resvg renders the filter but ignores the blend mode (verified), so we bake the
 * tile once and composite it with straight alpha instead.
 *
 * Straight alpha reads milkier than overlay at the same opacity, hence the default
 * strength multiplier below.
 */
export const defaultGrainStrength = 0.35;

export const grainTileSize = 90;

/** Byte-identical to the filter inlined in the website's style.css. */
export const grainSvg = `<svg viewBox="0 0 ${grainTileSize} ${grainTileSize}" width="${grainTileSize}" height="${grainTileSize}" xmlns="http://www.w3.org/2000/svg"><filter id="noise"><feTurbulence type="fractalNoise" baseFrequency="1.35" numOctaves="5" stitchTiles="stitch"/><feColorMatrix type="saturate" values="0"/></filter><rect width="${grainTileSize}" height="${grainTileSize}" filter="url(#noise)" opacity="0.95"/></svg>`;

let grainTilePromise: Promise<string> | undefined;
let grainPixelsPromise: Promise<Uint8Array> | undefined;

/** A cached 90x90 grayscale noise tile as a PNG data URI. */
export function getGrainTile(rasterizeSvg: SvgRasterizer) {
  grainTilePromise ??= Promise.resolve(rasterizeSvg(grainSvg)).then(
    (png) => `data:image/png;base64,${Buffer.from(png).toString("base64")}`,
  );

  return grainTilePromise;
}

/** A cached 90x90 grayscale noise tile as raw RGBA bytes (`90 * 90 * 4`). */
export function getGrainTilePixels(rasterizeRawSvg: RawSvgRasterizer): Promise<Uint8Array> {
  grainPixelsPromise ??= Promise.resolve(rasterizeRawSvg(grainSvg)).then(({ pixels }) =>
    pixels instanceof Uint8Array ? pixels : new Uint8Array(pixels),
  );

  return grainPixelsPromise;
}
