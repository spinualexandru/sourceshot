/**
 * Simplifies redundant SVG structures satori emits so resvg (both native and
 * WebAssembly) renders snapshots dramatically faster:
 *
 * 1. Removes chained no-op opacity-1.0 masks (`satori_om-*`) that only paint a full-white
 *    rectangle (optionally referencing another no-op mask). Without this, resvg allocates
 *    and composites a full-canvas alpha mask buffer for every single token span.
 * 2. Strips redundant full-canvas `satori_cp-id` clip references (the SVG viewport already
 *    clips to `viewBox`) and clamps any remaining `satori_s-*` shadow filter regions to the
 *    actual canvas bounds (satori otherwise sets filter regions to >200% × 300% of the frame).
 * 3. Groups consecutive `<path>` siblings and adjacent `<g clip-path="..."><path/></g>`
 *    wrappers sharing the same `clip-path` under a single clipped `<g>`.
 * 4. Unwraps single-gradient `<pattern>` wrappers into direct gradient fills.
 * 5. Optional `fastShadows` mode (used by the WASM VS Code extension): replaces satori's
 *    CPU-heavy `<filter><feGaussianBlur>` passes with 18 concentric translucent rounded
 *    rectangles behind the card, and converts matching full-card clipped `<rect>` layers to
 *    direct `rx`/`ry` rounded rectangles to eliminate full-canvas clip masks.
 */

export type FastShadowOptions = {
  /** Base RGB colour string like `"rgb(0, 0, 0)"` or hex `"#000000"`. */
  color: string;
  /** Multiplier for shadow opacity (`1` for dark themes, `~0.65` for light themes). */
  opacityScale: number;
};

export type OptimizeSvgOptions = {
  width?: number;
  height?: number;
  fastShadows?: FastShadowOptions;
};

const noopMaskDefPattern =
  /<mask id="(satori_om-[^"]+)"[^>]*>(?:<g mask="url\(#([^)]+)\)">)?<rect[^>]*fill="#fff"\s*\/>(?:<\/g>)?<\/mask>/g;

const anyOmMaskDefPattern = /<mask id="(satori_om-[^"]+)"[^>]*>[\s\S]*?<\/mask>/g;
const omMaskRefPattern = / mask="url\(#(satori_om-[^)]+)\)"/g;

const singleGradientPattern =
  /<pattern id="([^"]+)" x="0" y="0" width="1" height="1" patternUnits="objectBoundingBox">(<(?:linear|radial)Gradient id="([^"]+)"[\s\S]*?<\/(?:linear|radial)Gradient>)<rect[^>]*fill="url\(#\3\)"\s*\/>(?:<\/pattern>)/g;

const pathRunPattern = /(?:<path\b[^>]*\/>){2,}/g;
const singlePathPattern = /<path\b[^>]*\/>/g;
const clipPathAttrPattern = / clip-path="url\(#([^)]+)\)"/;
const clippedGroupRunPattern = /(?:<g clip-path="url\(#([^)]+)\)">(?:<path\b[^>]*\/>)+<\/g>){2,}/g;
const singleClippedGroupPattern = /<g clip-path="url\(#([^)]+)\)">((?:<path\b[^>]*\/>)+)<\/g>/g;

const shadowCardPattern =
  /<mask id="satori_ms-[^"]+"[^>]*>[\s\S]*?<path x="(\d+(?:\.\d+)?)" y="(\d+(?:\.\d+)?)" width="(\d+(?:\.\d+)?)" height="(\d+(?:\.\d+)?)"/;
const innerCardClipPattern =
  /<clipPath id="(satori_cp-[^"]+)"[^>]*><path x="(\d+(?:\.\d+)?)" y="(\d+(?:\.\d+)?)" width="(\d+(?:\.\d+)?)" height="(\d+(?:\.\d+)?)" d="M[^a]*a(\d+(?:\.\d+)?),(\d+(?:\.\d+)?)/;

function escapeRegex(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function groupClipPathsInRun(run: string): string {
  const paths = run.match(singlePathPattern);
  if (!paths || paths.length < 2) {
    return run;
  }

  const output: string[] = [];
  let activeClip: string | undefined;
  let grouped: string[] = [];

  const flush = () => {
    if (grouped.length === 0) {
      return;
    }
    if (activeClip && grouped.length >= 2) {
      output.push(`<g clip-path="url(#${activeClip})">${grouped.join("")}</g>`);
    } else if (activeClip) {
      output.push(grouped[0].replace("<path", `<path clip-path="url(#${activeClip})"`));
    } else {
      output.push(...grouped);
    }
    activeClip = undefined;
    grouped = [];
  };

  for (const tag of paths) {
    const clipMatch = clipPathAttrPattern.exec(tag);
    // Keep paths with mask/filter untouched so compositing order never changes.
    const canGroup = clipMatch !== null && !tag.includes(' mask="') && !tag.includes(' filter="');

    if (!canGroup) {
      flush();
      output.push(tag);
      continue;
    }

    const clipId = clipMatch[1];
    const stripped = tag.replace(clipPathAttrPattern, "");

    if (activeClip === clipId) {
      grouped.push(stripped);
    } else {
      flush();
      activeClip = clipId;
      grouped = [stripped];
    }
  }

  flush();
  return output.join("");
}

function mergeAdjacentClippedGroups(run: string): string {
  const output: string[] = [];
  let activeClip: string | undefined;
  let innerPaths: string[] = [];

  const flush = () => {
    if (innerPaths.length === 0 || !activeClip) {
      return;
    }
    output.push(`<g clip-path="url(#${activeClip})">${innerPaths.join("")}</g>`);
    activeClip = undefined;
    innerPaths = [];
  };

  for (const match of run.matchAll(singleClippedGroupPattern)) {
    const clipId = match[1];
    const body = match[2];
    if (activeClip === clipId) {
      innerPaths.push(body);
    } else {
      flush();
      activeClip = clipId;
      innerPaths = [body];
    }
  }

  flush();
  return output.join("");
}

function buildSteppedShadowRects(
  x: number,
  y: number,
  width: number,
  height: number,
  options: FastShadowOptions,
): string {
  const steps = 18;
  const rects: string[] = [];

  for (let i = steps; i >= 1; i -= 1) {
    const t = i / steps;
    const spread = Number((t * 28).toFixed(2));
    const dy = Number((t * 20 + 1).toFixed(2));
    const rx = Number((32 + spread * 0.55).toFixed(2));
    const opacity = Number(((0.008 + (1 - t) ** 2.2 * 0.036) * options.opacityScale).toFixed(4));
    rects.push(
      `<rect x="${Number((x - spread).toFixed(2))}" y="${Number((y - spread + dy).toFixed(2))}" width="${Number((width + spread * 2).toFixed(2))}" height="${Number((height + spread * 2).toFixed(2))}" rx="${rx}" ry="${rx}" fill="${options.color}" fill-opacity="${opacity}"/>`,
    );
  }

  return rects.join("");
}

export function optimizeSatoriSvg(svg: string, options: OptimizeSvgOptions = {}): string {
  // 1. Fixed-point elimination of provably no-op satori opacity masks.
  const noopMasks = new Set<string>();
  let changed = true;

  while (changed) {
    changed = false;
    for (const match of svg.matchAll(noopMaskDefPattern)) {
      const id = match[1];
      const parentId = match[2];
      if (noopMasks.has(id)) {
        continue;
      }
      if (!parentId || noopMasks.has(parentId)) {
        noopMasks.add(id);
        changed = true;
      }
    }
  }

  let out = svg;
  if (noopMasks.size > 0) {
    out = out.replace(anyOmMaskDefPattern, (full, id: string) => (noopMasks.has(id) ? "" : full));
    out = out.replace(omMaskRefPattern, (full, id: string) => (noopMasks.has(id) ? "" : full));
  }

  // 2. Strip full-canvas root clip-path references (`satori_cp-id`).
  out = out.replace(/ clip-path="url\(#satori_cp-id\)"/g, "");

  // 3. Group consecutive sibling <path/> elements and adjacent <g clip-path="..."><path/></g>
  //    wrappers sharing the same clip-path into a single clipped group.
  out = out.replace(pathRunPattern, groupClipPathsInRun);
  out = out.replace(clippedGroupRunPattern, mergeAdjacentClippedGroups);

  // 4. Unwrap satori single-gradient <pattern> wrappers into direct gradient fills.
  const patternToGradient = new Map<string, string>();
  out = out.replace(
    singleGradientPattern,
    (_full, patternId: string, gradientMarkup: string, gradId: string) => {
      patternToGradient.set(patternId, gradId);
      return gradientMarkup;
    },
  );

  if (patternToGradient.size > 0) {
    out = out.replace(/url\(#([^)]+)\)/g, (full, id: string) => {
      const gradId = patternToGradient.get(id);
      return gradId ? `url(#${gradId})` : full;
    });
  }

  // 5. Either replace slow blur filters with fast stepped vector shadows (`fastShadows`),
  //    or clamp satori's oversized filter bounding boxes to the canvas bounds.
  if (options.fastShadows) {
    const cardMatch = shadowCardPattern.exec(out);
    const innerClipMatch = innerCardClipPattern.exec(out);

    out = out
      .replace(/<g\b[^>]*\bfilter="url\(#satori_s-[^)]+\)"[^>]*>[\s\S]*?<\/g>/g, "")
      .replace(/<filter id="satori_s-[^"]+"[^>]*>[\s\S]*?<\/filter>/g, "")
      .replace(/<mask id="satori_ms-[^"]+"[^>]*>[\s\S]*?<\/mask>/g, "");

    if (innerClipMatch) {
      const [, clipId, cx, cy, cw, ch, rx, ry] = innerClipMatch;
      const escapedId = escapeRegex(clipId);
      const rectClipRe = new RegExp(
        `<rect x="${escapeRegex(cx)}" y="${escapeRegex(cy)}" width="${escapeRegex(cw)}" height="${escapeRegex(ch)}"([^>]*?) clip-path="url\\(#${escapedId}\\)"\\/>`,
        "g",
      );
      out = out.replace(
        rectClipRe,
        `<rect x="${cx}" y="${cy}" width="${cw}" height="${ch}" rx="${rx}" ry="${ry}"$1/>`,
      );
      out = out.replace(new RegExp(`<g clip-path="url\\(#${escapedId}\\)">`, "g"), "<g>");
    }

    if (cardMatch) {
      const [, rawX, rawY, rawW, rawH] = cardMatch;
      const shadowMarkup = buildSteppedShadowRects(
        Number(rawX),
        Number(rawY),
        Number(rawW),
        Number(rawH),
        options.fastShadows,
      );
      const anchor = `<path x="${rawX}" y="${rawY}" width="${rawW}" height="${rawH}"`;
      out = out.replace(anchor, `${shadowMarkup}${anchor}`);
    }
  } else if (options.width !== undefined && options.height !== undefined) {
    const { width, height } = options;
    out = out.replace(
      /<filter id="(satori_s-[^"]+)"[^>]*>/g,
      `<filter id="$1" filterUnits="userSpaceOnUse" x="0" y="0" width="${width}" height="${height}">`,
    );
  }

  return out;
}
