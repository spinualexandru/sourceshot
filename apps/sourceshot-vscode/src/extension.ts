import { basename, join } from "node:path";
import * as vscode from "vscode";
import { themeOptions } from "@sourceshot/core";
import { copyPngToClipboard, disposeClipboard, warmupClipboard } from "./clipboard.ts";
import { getExtensionSettings } from "./config.ts";
import { resolveEditorLanguage } from "./language.ts";
import { createSnapshotRenderer } from "./renderer.ts";
import { dedentCode, isLikelyBinary, normalizeLineEndings } from "./selection.ts";
import { ShutterController } from "./shutter.ts";

type CaptureSource = {
  code: string;
  filePath?: string;
  label: string;
  vscodeLanguageId?: string;
  flashEditor?: vscode.TextEditor;
};

const maxFileBytes = 2 * 1024 * 1024; // 2 MiB guard for huge files

function findVisibleEditorByUri(uri: vscode.Uri): vscode.TextEditor | undefined {
  const key = uri.toString();
  return vscode.window.visibleTextEditors.find((editor) => editor.document.uri.toString() === key);
}

function extractFromEditor(editor: vscode.TextEditor, dedentSelection: boolean): CaptureSource {
  const { document, selections } = editor;
  const nonEmptySelections = selections.filter((selection) => !selection.isEmpty);
  const filePath = document.isUntitled ? undefined : document.uri.fsPath;
  const label = document.isUntitled ? "Untitled" : basename(document.uri.fsPath);

  if (nonEmptySelections.length > 0) {
    const snippets = nonEmptySelections.map((selection) => {
      const selected = document.getText(selection);
      return dedentSelection ? dedentCode(selected) : normalizeLineEndings(selected);
    });

    return {
      code: snippets.join("\n\n"),
      filePath,
      label: `${label} (selection)`,
      vscodeLanguageId: document.languageId,
      flashEditor: editor,
    };
  }

  return {
    code: normalizeLineEndings(document.getText()),
    filePath,
    label,
    vscodeLanguageId: document.languageId,
    flashEditor: editor,
  };
}

async function extractFromFileUri(uri: vscode.Uri): Promise<CaptureSource> {
  const openDoc = vscode.workspace.textDocuments.find(
    (doc) => doc.uri.toString() === uri.toString(),
  );
  const flashEditor = findVisibleEditorByUri(uri) ?? vscode.window.activeTextEditor;
  const filePath = uri.fsPath;
  const label = basename(filePath) || uri.path;

  if (openDoc) {
    return {
      code: normalizeLineEndings(openDoc.getText()),
      filePath,
      label,
      vscodeLanguageId: openDoc.languageId,
      flashEditor,
    };
  }

  const stat = await vscode.workspace.fs.stat(uri);
  if ((stat.type & vscode.FileType.Directory) !== 0) {
    throw new Error("Cannot screenshot a folder. Select a source file instead.");
  }
  if (stat.size > maxFileBytes) {
    throw new Error(`File "${label}" is too large to screenshot (limit is 2 MB).`);
  }

  const bytes = await vscode.workspace.fs.readFile(uri);
  if (isLikelyBinary(bytes)) {
    throw new Error(
      `"${label}" appears to be a binary file and cannot be rendered as source code.`,
    );
  }

  const code = normalizeLineEndings(new TextDecoder("utf-8").decode(bytes));
  return {
    code,
    filePath,
    label,
    flashEditor,
  };
}

export function activate(context: vscode.ExtensionContext) {
  const assetsDir = join(context.extensionPath, "dist", "assets");
  const renderer = createSnapshotRenderer(assetsDir);
  const shutter = new ShutterController();
  const statusBar = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 100);
  let statusResetTimer: ReturnType<typeof setTimeout> | undefined;

  // Pre-warm WASM, highlighter, fonts, grain tile, and Windows clipboard daemon in the background.
  void renderer.warmup().catch(() => {});
  warmupClipboard();

  const showTransientStatus = (text: string, durationMs = 3000) => {
    if (statusResetTimer) {
      clearTimeout(statusResetTimer);
      statusResetTimer = undefined;
    }
    statusBar.text = text;
    statusBar.show();
    if (durationMs > 0) {
      statusResetTimer = setTimeout(() => {
        statusBar.hide();
        statusResetTimer = undefined;
      }, durationMs);
    }
  };

  const captureAndCopy = async (source: CaptureSource) => {
    if (source.code.trim().length === 0) {
      void vscode.window.showInformationMessage(
        "SourceShot: Nothing to screenshot (file is empty).",
      );
      return;
    }

    const settings = getExtensionSettings();
    const language = resolveEditorLanguage(source.vscodeLanguageId, source.filePath);

    showTransientStatus("$(loading~spin) SourceShot: Capturing...", 0);

    // Run the ~225ms flash concurrently with cooperative PNG rendering + async zlib
    // compression so the flash animates smoothly while the image is already ready to copy.
    const flashPromise =
      settings.shutterEffect === "flash" ? shutter.flash(source.flashEditor) : Promise.resolve();

    try {
      const [{ png, width, height }] = await Promise.all([
        renderer.renderPng({
          code: source.code,
          language,
          theme: settings.theme,
          viewport: settings.viewport,
          maxCardWidth: settings.maxCardWidth,
          grainStrength: settings.grainStrength,
          scale: settings.scale,
        }),
        flashPromise,
      ]);

      await copyPngToClipboard(png);
      showTransientStatus(`$(device-camera) SourceShot copied (${width}×${height})`, 3200);
    } catch (error) {
      statusBar.hide();
      throw error;
    }
  };

  const handleCaptureError = (error: unknown) => {
    const message = error instanceof Error ? error.message : String(error);
    void vscode.window.showErrorMessage(`SourceShot: ${message}`);
  };

  // Case 1 (editor title camera icon), Case 2 (editor right-click -> Screenshot), and Command Palette
  const screenshotCommand = vscode.commands.registerCommand(
    "sourceshot.screenshot",
    async (uri?: vscode.Uri) => {
      try {
        const settings = getExtensionSettings();
        const targetEditor =
          (uri ? findVisibleEditorByUri(uri) : undefined) ?? vscode.window.activeTextEditor;

        if (targetEditor && (!uri || targetEditor.document.uri.toString() === uri.toString())) {
          const source = extractFromEditor(targetEditor, settings.dedentSelection);
          await captureAndCopy(source);
          return;
        }

        if (uri) {
          const source = await extractFromFileUri(uri);
          await captureAndCopy(source);
          return;
        }

        void vscode.window.showWarningMessage(
          "SourceShot: Open a file or select code to screenshot.",
        );
      } catch (error) {
        handleCaptureError(error);
      }
    },
  );

  // Case 3 (Explorer right-click on file -> Screenshot)
  const screenshotFileCommand = vscode.commands.registerCommand(
    "sourceshot.screenshotFile",
    async (uri?: vscode.Uri) => {
      try {
        const targetUri = uri ?? vscode.window.activeTextEditor?.document.uri;
        if (!targetUri) {
          void vscode.window.showWarningMessage("SourceShot: Select a file to screenshot.");
          return;
        }

        const source = await extractFromFileUri(targetUri);
        await captureAndCopy(source);
      } catch (error) {
        handleCaptureError(error);
      }
    },
  );

  const selectThemeCommand = vscode.commands.registerCommand("sourceshot.selectTheme", async () => {
    const config = vscode.workspace.getConfiguration("sourceshot");
    const current = config.get<string>("theme", "auto");
    const items: Array<vscode.QuickPickItem & { value: string }> = [
      {
        label: "Auto",
        description: "Follow VS Code light/dark theme",
        picked: current === "auto",
        value: "auto",
      },
      ...themeOptions.map((option) => ({
        label: option.label,
        description: option.value,
        picked: current === option.value,
        value: option.value,
      })),
    ];

    const choice = await vscode.window.showQuickPick(items, {
      placeHolder: `Select SourceShot theme (current: ${current})`,
    });

    if (choice) {
      await config.update("theme", choice.value, vscode.ConfigurationTarget.Global);
      showTransientStatus(`$(paintcan) SourceShot theme: ${choice.label}`, 2500);
    }
  });

  context.subscriptions.push(
    shutter,
    statusBar,
    screenshotCommand,
    screenshotFileCommand,
    selectThemeCommand,
    {
      dispose: () => {
        disposeClipboard();
        if (statusResetTimer) {
          clearTimeout(statusResetTimer);
          statusResetTimer = undefined;
        }
      },
    },
  );
}

export function deactivate() {
  // All resources are cleaned up via context.subscriptions.
}
