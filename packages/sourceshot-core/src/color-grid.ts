/** A smooth RGB field sampled every `gridStep` CSS pixels and interpolated between. */
export type ColorGrid = { data: Float32Array; w: number; h: number };

/** Every field SourceShot paints is soft enough to interpolate at this pitch. */
export const gridStep = 8;

export function createGrid(
  width: number,
  height: number,
  evaluate: (x: number, y: number, out: Float32Array) => void,
): ColorGrid {
  const w = Math.max(2, Math.ceil(width / gridStep) + 1);
  const h = Math.max(2, Math.ceil(height / gridStep) + 1);
  const data = new Float32Array(w * h * 3);
  const color = new Float32Array(4);

  for (let gy = 0; gy < h; gy += 1) {
    for (let gx = 0; gx < w; gx += 1) {
      evaluate(gx * gridStep, gy * gridStep, color);
      const off = (gy * w + gx) * 3;
      data[off] = color[0];
      data[off + 1] = color[1];
      data[off + 2] = color[2];
    }
  }

  return { data, w, h };
}

/** One channel at a point, clamped to the grid's edges. */
export function sampleGridChannel(
  { data, w, h }: ColorGrid,
  x: number,
  y: number,
  channel: number,
): number {
  const fx = Math.min(w - 1, Math.max(0, x / gridStep));
  const fy = Math.min(h - 1, Math.max(0, y / gridStep));
  const gx = Math.min(w - 2, fx | 0);
  const gy = Math.min(h - 2, fy | 0);
  const tx = fx - gx;
  const top = (gy * w + gx) * 3 + channel;
  const bottom = top + w * 3;
  const upper = data[top] + (data[top + 3] - data[top]) * tx;
  const lower = data[bottom] + (data[bottom + 3] - data[bottom]) * tx;
  return upper + (lower - upper) * (fy - gy);
}
