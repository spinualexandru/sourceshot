import {
  type AppTheme,
  type ColorGrid,
  createBackdropGrid,
  getBackdropGradients,
  renderGlassPixels,
} from "@sourceshot/core";

let lastBackdrop: { key: string; grid: ColorGrid } | undefined;

/** Every piece of glass on the page bends the same scene, so they share one copy of it. */
function getBackdrop(theme: AppTheme, width: number, height: number) {
  const key = `${theme} ${width} ${height}`;
  if (lastBackdrop?.key !== key) {
    lastBackdrop = { key, grid: createBackdropGrid(getBackdropGradients(theme), width, height) };
  }
  return lastBackdrop.grid;
}

export type GlassRimOptions = {
  /** The element whose `--backdrop` shows behind the glass, which the rim bends. */
  scene: HTMLElement;
  theme: AppTheme;
  scale: number;
  radius?: number;
  bevel?: number;
};

/** Paints a glass rim onto a canvas that covers the glass. */
export function paintGlassRim(
  canvas: HTMLCanvasElement,
  { scene, theme, scale, radius, bevel }: GlassRimOptions,
) {
  // Not the bounding box, which shrinks while a menu scales into view.
  const { offsetWidth, offsetHeight } = canvas;
  const context = canvas.getContext("2d");

  if (!context || offsetWidth === 0 || offsetHeight === 0) {
    return;
  }

  const glass = canvas.getBoundingClientRect();
  const frame = scene.getBoundingClientRect();
  const { pixels, width, height } = renderGlassPixels({
    theme,
    width: offsetWidth,
    height: offsetHeight,
    radius,
    bevel,
    scale,
    backdrop: getBackdrop(theme, frame.width, frame.height),
    x: glass.left - frame.left,
    y: glass.top - frame.top,
  });
  canvas.width = width;
  canvas.height = height;
  context.putImageData(new ImageData(pixels, width, height), 0, 0);
}
