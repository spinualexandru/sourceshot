import { LitElement, css, html } from "lit";
import { customElement, property, query } from "lit/decorators.js";
import { defaultTheme, isAppTheme } from "@sourceshot/core";
import { paintGlassRim } from "../glass-rim.ts";

const rims = new Set<GlassRim>();

function repaintRims() {
  for (const rim of rims) {
    rim.paint();
  }
}

let repaintRequest = 0;

function requestRepaint() {
  cancelAnimationFrame(repaintRequest);
  repaintRequest = requestAnimationFrame(repaintRims);
}

/** Watches everything that changes the scene behind the glass without resizing the glass. */
function watchScene() {
  new MutationObserver(repaintRims).observe(document.documentElement, {
    attributeFilter: ["data-theme"],
  });
  new ResizeObserver(requestRepaint).observe(document.body);
  window.addEventListener("scroll", requestRepaint, { passive: true });
}

let watching = false;

/**
 * The bevelled edge of the glass it is placed in. It fills its parent, which needs a position,
 * and takes on its rounded corners.
 */
@customElement("glass-rim")
export class GlassRim extends LitElement {
  static styles = css`
    :host {
      position: absolute;
      inset: 0;
      display: block;
      border-radius: inherit;
      pointer-events: none;
    }

    canvas {
      display: block;
      width: 100%;
      height: 100%;
    }
  `;

  /** Width of the bevel in CSS pixels. The code card's when left out. */
  @property({ type: Number })
  bevel?: number;

  @query("canvas")
  private readonly canvas?: HTMLCanvasElement;

  private readonly sizeObserver = new ResizeObserver(() => this.paint());

  override connectedCallback() {
    super.connectedCallback();
    if (!watching) {
      watching = true;
      watchScene();
    }
    rims.add(this);
    this.sizeObserver.observe(this);
  }

  override disconnectedCallback() {
    super.disconnectedCallback();
    rims.delete(this);
    this.sizeObserver.disconnect();
  }

  paint() {
    const theme = document.documentElement.dataset.theme ?? null;

    if (this.canvas) {
      paintGlassRim(this.canvas, {
        scene: document.body,
        theme: isAppTheme(theme) ? theme : defaultTheme,
        scale: window.devicePixelRatio,
        radius: Number.parseFloat(getComputedStyle(this).borderTopLeftRadius),
        bevel: this.bevel,
      });
    }
  }

  protected override render() {
    return html`<canvas></canvas>`;
  }
}
