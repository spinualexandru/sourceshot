import { html, render } from "lit";
import { unsafeHTML } from "lit/directives/unsafe-html.js";
import {
  type AppTheme,
  type CodeLanguage,
  defaultTheme,
  getSnapshotPadding,
  getSnapshotPixelRatio,
  isAppTheme,
  isCodeLanguage,
  languageOptions,
  maxSnapshotWidth,
  minSnapshotHeight,
  minSnapshotWidth,
  renderCodeHtml,
} from "@sourceshot/core";
import { downloadBlob, openBlobImage } from "./blob-actions.ts";
import { paintGlassRim } from "./glass-rim.ts";
import { applyTheme, applyThemeProperties } from "./theme.ts";

let htmlToImagePromise: Promise<typeof import("html-to-image")> | undefined;

async function getHtmlToImage() {
  htmlToImagePromise ??= import("html-to-image");
  return htmlToImagePromise;
}

function waitForLayout() {
  return new Promise<void>((resolve) => {
    requestAnimationFrame(() => {
      requestAnimationFrame(() => resolve());
    });
  });
}

async function createSnapshotFrame(codeHtml: string, theme: AppTheme) {
  const initialWidth = Math.max(minSnapshotWidth, Math.min(window.innerWidth, maxSnapshotWidth));
  let snapshotPadding = getSnapshotPadding(initialWidth);
  const host = document.createElement("div");
  const frame = document.createElement("div");
  host.className = "snapshot-host";
  frame.className = "snapshot-frame";
  applyThemeProperties(frame, theme);
  frame.style.setProperty("--snapshot-width", `${initialWidth}px`);
  frame.style.setProperty("--snapshot-height", `${initialWidth}px`);
  frame.style.setProperty("--snapshot-padding", `${snapshotPadding}px`);
  render(
    html`
      <div class="code__container code__container--snapshot">
        <div class="code__glass" aria-hidden="true">
          <div class="code__pane"></div>
          <canvas class="code__rim"></canvas>
        </div>
        <div class="code__editor code__editor--snapshot">
          <div class="code__output code__output--snapshot" aria-hidden="true">
            ${unsafeHTML(codeHtml)}
          </div>
        </div>
      </div>
    `,
    frame,
  );
  host.appendChild(frame);

  document.body.appendChild(host);
  await waitForLayout();

  const codeContainer = frame.querySelector<HTMLElement>(".code__container--snapshot");
  const measure = () => {
    if (!codeContainer) {
      return { width: initialWidth, height: initialWidth };
    }

    return {
      width: codeContainer.scrollWidth + snapshotPadding * 2,
      height: codeContainer.scrollHeight + snapshotPadding * 2,
    };
  };

  let measuredSize = measure();
  let width = Math.ceil(Math.max(minSnapshotWidth, measuredSize.width));
  let height = Math.ceil(Math.max(minSnapshotHeight, measuredSize.height));
  const fittedPadding = getSnapshotPadding(width);

  if (fittedPadding !== snapshotPadding) {
    snapshotPadding = fittedPadding;
    frame.style.setProperty("--snapshot-padding", `${snapshotPadding}px`);
    await waitForLayout();

    measuredSize = measure();
    width = Math.ceil(Math.max(minSnapshotWidth, measuredSize.width));
    height = Math.ceil(Math.max(minSnapshotHeight, measuredSize.height));
  }

  frame.style.setProperty("--snapshot-width", `${width}px`);
  frame.style.setProperty("--snapshot-height", `${height}px`);
  await waitForLayout();

  const pixelRatio = getSnapshotPixelRatio(width, height);
  const rim = frame.querySelector<HTMLCanvasElement>(".code__rim");
  if (rim) {
    paintGlassRim(rim, { scene: frame, theme, scale: pixelRatio });
  }

  return { frame, host, width, height, pixelRatio };
}

export async function createPageSnapshotBlob(
  code: string,
  language: CodeLanguage,
  theme: AppTheme,
) {
  const codeHtml = await renderCodeHtml(code, language, theme);
  const { frame, host, width, height, pixelRatio } = await createSnapshotFrame(codeHtml, theme);

  try {
    const { toBlob } = await getHtmlToImage();
    const blob = await toBlob(frame, {
      height,
      pixelRatio,
      skipAutoScale: true,
      // The snapshot uses system fonts. The wordmark font is outside the frame.
      skipFonts: true,
      width,
    });

    if (!blob) {
      throw new Error("Snapshot export did not produce an image.");
    }

    return blob;
  } finally {
    host.remove();
  }
}

export async function downloadPageSnapshot(code: string, language: CodeLanguage, theme: AppTheme) {
  const blob = await createPageSnapshotBlob(code, language, theme);
  downloadBlob(blob, "snapshot-page.png");
  return blob;
}

export async function openPageSnapshot(
  code: string,
  requestedLanguage: string | null,
  requestedTheme: string | null,
) {
  const language = isCodeLanguage(requestedLanguage) ? requestedLanguage : languageOptions[0].value;
  const theme = isAppTheme(requestedTheme) ? requestedTheme : defaultTheme;
  applyTheme(theme);
  const blob = await downloadPageSnapshot(code, language, theme);
  openBlobImage(blob);
}
