import * as vscode from "vscode";

function sleep(ms: number) {
  return new Promise<void>((resolve) => {
    setTimeout(resolve, ms);
  });
}

function isDarkTheme() {
  const kind = vscode.window.activeColorTheme.kind;
  return kind === vscode.ColorThemeKind.Dark || kind === vscode.ColorThemeKind.HighContrast;
}

function getVisibleViewportRange(editor: vscode.TextEditor): vscode.Range | undefined {
  const visible = editor.visibleRanges;
  if (visible.length === 0) {
    return undefined;
  }

  const startLine = visible[0].start.line;
  const endLine = visible[visible.length - 1].end.line;
  const safeEnd = Math.min(endLine, Math.max(0, editor.document.lineCount - 1));

  return new vscode.Range(
    new vscode.Position(startLine, 0),
    editor.document.lineAt(safeEnd).range.end,
  );
}

type FlashFrame = {
  backgroundColor: string;
  opacity?: string;
  durationMs: number;
};

const darkFlashFrames: readonly FlashFrame[] = [
  { backgroundColor: "rgba(255, 255, 255, 0.88)", opacity: "0.12", durationMs: 65 },
  { backgroundColor: "rgba(255, 255, 255, 0.54)", opacity: "0.45", durationMs: 55 },
  { backgroundColor: "rgba(255, 255, 255, 0.26)", opacity: "0.75", durationMs: 55 },
  { backgroundColor: "rgba(255, 255, 255, 0.1)", durationMs: 50 },
];

const lightFlashFrames: readonly FlashFrame[] = [
  { backgroundColor: "rgba(185, 195, 215, 0.72)", opacity: "0.14", durationMs: 55 },
  { backgroundColor: "rgba(255, 255, 255, 0.9)", opacity: "0.35", durationMs: 60 },
  { backgroundColor: "rgba(205, 215, 232, 0.36)", opacity: "0.72", durationMs: 55 },
  { backgroundColor: "rgba(205, 215, 232, 0.14)", durationMs: 50 },
];

export class ShutterController implements vscode.Disposable {
  private readonly activeTokens = new WeakMap<vscode.TextEditor, number>();
  private readonly decorations = new Set<vscode.TextEditorDecorationType>();

  private track(decoration: vscode.TextEditorDecorationType) {
    this.decorations.add(decoration);
    return decoration;
  }

  private release(decoration: vscode.TextEditorDecorationType | undefined) {
    if (!decoration) {
      return;
    }
    this.decorations.delete(decoration);
    decoration.dispose();
  }

  /**
   * Plays a clean, full-width camera flash directly over the visible editor viewport
   * (~225ms total). Uses `isWholeLine` background fill and text opacity only — never
   * `border` or `outline` — so it never renders per-line highlight boxes.
   */
  async flash(editor: vscode.TextEditor | undefined): Promise<void> {
    if (!editor) {
      return;
    }

    const viewportRange = getVisibleViewportRange(editor);
    if (!viewportRange) {
      return;
    }

    const token = (this.activeTokens.get(editor) ?? 0) + 1;
    this.activeTokens.set(editor, token);

    const frames = isDarkTheme() ? darkFlashFrames : lightFlashFrames;
    const ranges = [viewportRange];
    let current: vscode.TextEditorDecorationType | undefined;

    try {
      for (const frame of frames) {
        if (this.activeTokens.get(editor) !== token) {
          return;
        }

        const next = this.track(
          vscode.window.createTextEditorDecorationType({
            isWholeLine: true,
            backgroundColor: frame.backgroundColor,
            ...(frame.opacity ? { opacity: frame.opacity } : {}),
          }),
        );

        editor.setDecorations(next, ranges);
        this.release(current);
        current = next;

        await sleep(frame.durationMs);
      }
    } finally {
      this.release(current);
    }
  }

  dispose() {
    for (const decoration of this.decorations) {
      decoration.dispose();
    }
    this.decorations.clear();
  }
}
