import { type ColorGrid, createGrid } from "./color-grid.ts";
import {
  type LinearGradientSpec,
  type RadialGradientSpec,
  blendOverOpaque,
  evalLinearGradient,
  evalRadialGradient,
  makeLinearGradient,
  makeStop,
} from "./gradient.ts";
import { type AppTheme, getTheme } from "./theme-definitions.ts";

/** A hex colour, with alpha digits when it is see-through, at a percentage along a gradient. */
export type BackdropStop = { at: number; color: string };

/** A CSS `circle` radial gradient. Its centre is a percentage of the frame, often outside it. */
export type BackdropFold = { x: number; y: number; stops: readonly BackdropStop[] };

export type Backdrop = {
  /** Linear gradient underneath everything, at `backdropAngle`. */
  base: readonly BackdropStop[];
  /** Back to front. */
  folds: readonly BackdropFold[];
};

export const backdropAngle = 135;

function mix(first: string, second: string, firstPercent: number): string {
  const channels = [1, 3, 5].map((start) => {
    const [a, b] = [first, second].map((hex) => Number.parseInt(hex.slice(start, start + 2), 16));
    const value = Math.round((a * firstPercent + b * (100 - firstPercent)) / 100);
    return value.toString(16).padStart(2, "0");
  });
  return `#${channels.join("")}`;
}

function withAlpha(hex: string, percent: number): string {
  return `${hex}${Math.round(percent * 2.55)
    .toString(16)
    .padStart(2, "0")}`;
}

/** How far each fold's edge is blurred, as a percentage of its gradient's radius. */
const edgeBlur = 24;

/**
 * The scene behind the card: broad, out-of-focus folds of colour, each a sheet with a lit lip
 * that casts a soft shadow on the one beneath. They sweep in from the corners and cross the
 * card's rim, which gives the glass something to bend without competing with the code.
 *
 * Every renderer paints from this, so the website, the CLI and VS Code cannot drift apart.
 */
export function getBackdrop(theme: AppTheme): Backdrop {
  const { variables } = getTheme(theme);
  const warm = variables["--bg-glow-warm"];
  const rose = variables["--bg-glow-rose"];
  const violet = variables["--bg-glow-violet"];
  const light = variables["--bg-glow-light"];

  const fold = (
    x: number,
    y: number,
    edge: number,
    body: string,
    lip: string,
    shadowPercent: number,
  ): BackdropFold => ({
    x,
    y,
    stops: [
      { at: edge - 20 - edgeBlur / 2, color: body },
      // An eased ramp from the lip to its shadow. A straight one would show as a line.
      ...[0, 0.25, 0.5, 0.75, 1].map((t) => {
        const eased = t * t * (3 - 2 * t);
        return {
          at: edge + (t - 0.5) * edgeBlur,
          color: withAlpha(mix(violet, lip, eased * 100), 100 - eased * (100 - shadowPercent)),
        };
      }),
      { at: edge + 16 + edgeBlur / 2, color: withAlpha(violet, 0) },
    ],
  });

  return {
    base: [
      { at: 0, color: mix(warm, light, 75) },
      { at: 60, color: rose },
      { at: 100, color: mix(violet, rose, 60) },
    ],
    folds: [
      fold(122, 122, 54, mix(violet, rose, 45), mix(rose, warm, 60), 34),
      fold(-16, 128, 50, mix(warm, rose, 65), mix(light, warm, 60), 36),
      fold(112, -30, 42, mix(rose, violet, 75), mix(warm, light, 70), 36),
    ],
  };
}

/** The same scene as a CSS `background-image` value. */
export function getBackdropCss(theme: AppTheme): string {
  const { base, folds } = getBackdrop(theme);
  const list = (stops: readonly BackdropStop[]) =>
    stops.map(({ at, color }) => `${color} ${at}%`).join(", ");

  return [
    // CSS lists the topmost layer first.
    ...folds
      .toReversed()
      .map(({ x, y, stops }) => `radial-gradient(circle at ${x}% ${y}%, ${list(stops)})`),
    `linear-gradient(${backdropAngle}deg, ${list(base)})`,
  ].join(", ");
}

export type BackdropGradients = {
  base: LinearGradientSpec;
  /** Back to front. */
  folds: readonly RadialGradientSpec[];
};

/** The same scene as gradients to evaluate per pixel. */
export function getBackdropGradients(theme: AppTheme): BackdropGradients {
  const { base, folds } = getBackdrop(theme);
  const toStops = (stops: readonly BackdropStop[]) =>
    stops.map(({ at, color }) => makeStop(at / 100, color));

  return {
    base: makeLinearGradient(backdropAngle, toStops(base)),
    folds: folds.map(({ x, y, stops }) => ({ px: x / 100, py: y / 100, stops: toStops(stops) })),
  };
}

/** The scene painted across a box of the given size. */
export function createBackdropGrid(
  { base, folds }: BackdropGradients,
  width: number,
  height: number,
): ColorGrid {
  const layer = new Float32Array(4);
  return createGrid(width, height, (x, y, out) => {
    evalLinearGradient(base, x, y, width, height, out);
    for (const fold of folds) {
      evalRadialGradient(fold, x, y, width, height, layer);
      blendOverOpaque(out, layer);
    }
  });
}
