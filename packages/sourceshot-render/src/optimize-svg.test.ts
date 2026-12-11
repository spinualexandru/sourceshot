import { describe, expect, it } from "vite-plus/test";
import { optimizeSatoriSvg } from "./optimize-svg.ts";

describe("optimizeSatoriSvg", () => {
  it("eliminates chained full-white satori_om opacity masks while preserving non-trivial masks", () => {
    const input = [
      '<svg xmlns="http://www.w3.org/2000/svg">',
      '<mask id="satori_om-root" x="0" y="0" width="100" height="100"><rect x="0" y="0" width="100" height="100" fill="#fff"/></mask>',
      '<mask id="satori_om-child" x="0" y="0" width="100" height="100"><g mask="url(#satori_om-root)"><rect x="0" y="0" width="100" height="100" fill="#fff"/></g></mask>',
      '<mask id="satori_om-translucent" x="0" y="0" width="100" height="100"><rect x="0" y="0" width="100" height="100" fill="#fff" opacity="0.5"/></mask>',
      '<path d="M0 0" mask="url(#satori_om-child)"/>',
      '<path d="M1 1" mask="url(#satori_om-translucent)"/>',
      "</svg>",
    ].join("");

    const output = optimizeSatoriSvg(input);

    expect(output).not.toContain("satori_om-root");
    expect(output).not.toContain("satori_om-child");
    expect(output).toContain('id="satori_om-translucent"');
    expect(output).toContain('mask="url(#satori_om-translucent)"');
  });

  it("groups consecutive sibling paths sharing the same clip-path", () => {
    const input = [
      '<path d="M0 0" clip-path="url(#cp-root)"/>',
      '<path d="M1 1" clip-path="url(#cp-card)"/>',
      '<path d="M2 2" clip-path="url(#cp-card)"/>',
      '<path d="M3 3" clip-path="url(#cp-card)"/>',
    ].join("");

    const output = optimizeSatoriSvg(input);

    expect(output).toBe(
      '<path clip-path="url(#cp-root)" d="M0 0"/><g clip-path="url(#cp-card)"><path d="M1 1"/><path d="M2 2"/><path d="M3 3"/></g>',
    );
  });

  it("merges adjacent clipped path groups sharing the same clip-path", () => {
    const input = [
      '<g clip-path="url(#cp-card)"><path d="M1 1"/></g>',
      '<g clip-path="url(#cp-card)"><path d="M2 2"/></g>',
      '<g clip-path="url(#cp-other)"><path d="M3 3"/></g>',
    ].join("");

    expect(optimizeSatoriSvg(input)).toBe(
      '<g clip-path="url(#cp-card)"><path d="M1 1"/><path d="M2 2"/></g><g clip-path="url(#cp-other)"><path d="M3 3"/></g>',
    );
  });

  it("unwraps single-gradient pattern wrappers into direct gradient fills", () => {
    const input =
      '<defs><pattern id="satori_pattern_0" x="0" y="0" width="1" height="1" patternUnits="objectBoundingBox"><linearGradient id="satori_bi_0"><stop offset="0%" stop-color="#000"/></linearGradient><rect x="0" y="0" width="10" height="10" fill="url(#satori_bi_0)"/></pattern></defs><rect fill="url(#satori_pattern_0)"/>';

    const output = optimizeSatoriSvg(input);

    expect(output).not.toContain("<pattern");
    expect(output).toContain('<linearGradient id="satori_bi_0">');
    expect(output).toContain('<rect fill="url(#satori_bi_0)"/>');
  });

  it("clamps oversized satori shadow filters to canvas bounds by default", () => {
    const input =
      '<filter id="satori_s-id-5-1" x="-57%" y="-113%" width="214%" height="326%"><feGaussianBlur stdDeviation="23"/></filter>';

    const output = optimizeSatoriSvg(input, { width: 800, height: 600 });

    expect(output).toContain(
      '<filter id="satori_s-id-5-1" filterUnits="userSpaceOnUse" x="0" y="0" width="800" height="600">',
    );
  });

  it("replaces shadow filters with smooth vector rects when fastShadows is enabled", () => {
    const input = [
      '<filter id="satori_s-id-5-1" x="-57%" y="-113%" width="214%" height="326%"><feGaussianBlur stdDeviation="23"/></filter>',
      '<mask id="satori_ms-id-5-1"><rect width="800" height="600" fill="#fff"/><path x="64" y="64" width="672" height="472" d="M96,64"/></mask>',
      '<g mask="url(#satori_ms-id-5-1)" filter="url(#satori_s-id-5-1)"><path d="M96,64"/></g>',
      '<path x="64" y="64" width="672" height="472" d="M96,64"/>',
    ].join("");

    const output = optimizeSatoriSvg(input, {
      width: 800,
      height: 600,
      fastShadows: { color: "#000000", opacityScale: 1 },
    });

    expect(output).not.toContain("<filter");
    expect(output).not.toContain("satori_ms-id-5-1");
    expect(output).toContain('fill="#000000" fill-opacity=');
    expect(output).toContain('<path x="64" y="64" width="672" height="472"');
  });
});
