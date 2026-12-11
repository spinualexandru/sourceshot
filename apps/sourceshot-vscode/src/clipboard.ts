import { type ChildProcessByStdio, spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { unlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Readable, Writable } from "node:stream";

type PipedStrategy = {
  kind: "pipe";
  command: string;
  args: string[];
};

type FileStrategy = {
  kind: "file";
  command: string;
  args: (path: string) => string[];
  env?: (path: string) => NodeJS.ProcessEnv;
};

type WslStrategy = {
  kind: "wsl";
};

type Strategy = PipedStrategy | FileStrategy | WslStrategy;

const windowsOneShotCommand =
  "Add-Type -AssemblyName System.Windows.Forms; Add-Type -AssemblyName System.Drawing; $img = [System.Drawing.Image]::FromFile($env:SOURCESHOT_CLIPBOARD_PATH); try { [System.Windows.Forms.Clipboard]::SetImage($img) } finally { $img.Dispose() }";

const windowsDaemonCommand = [
  "Add-Type -AssemblyName System.Windows.Forms;",
  "Add-Type -AssemblyName System.Drawing;",
  "while (($line = [Console]::In.ReadLine()) -ne $null) {",
  "  if ([string]::IsNullOrWhiteSpace($line)) { continue }",
  "  try {",
  "    $img = [System.Drawing.Image]::FromFile($line);",
  "    try { [System.Windows.Forms.Clipboard]::SetImage($img) } finally { $img.Dispose() }",
  "    [Console]::Out.WriteLine('OK');",
  "  } catch {",
  "    [Console]::Out.WriteLine('ERR');",
  "  }",
  "  [Console]::Out.Flush();",
  "}",
].join(" ");

class WindowsClipboardWorker {
  private child: ChildProcessByStdio<Writable, Readable, null> | undefined;
  private stdoutBuffer = "";
  private queue: Array<{ resolve: (ok: boolean) => void }> = [];

  private ensureChild() {
    if (this.child && !this.child.killed && this.child.exitCode === null) {
      return this.child;
    }

    const child = spawn(
      "powershell.exe",
      ["-STA", "-NoProfile", "-NonInteractive", "-Command", windowsDaemonCommand],
      {
        stdio: ["pipe", "pipe", "ignore"],
        windowsHide: true,
      },
    );

    this.child = child;
    this.stdoutBuffer = "";

    child.stdout.setEncoding("utf8");
    child.stdout.on("data", (chunk: string) => {
      this.stdoutBuffer += chunk;
      let newlineIndex = this.stdoutBuffer.indexOf("\n");
      while (newlineIndex !== -1) {
        const line = this.stdoutBuffer.slice(0, newlineIndex).trim();
        this.stdoutBuffer = this.stdoutBuffer.slice(newlineIndex + 1);
        const pending = this.queue.shift();
        pending?.resolve(line === "OK");
        newlineIndex = this.stdoutBuffer.indexOf("\n");
      }
    });

    const failPending = () => {
      if (this.child === child) {
        this.child = undefined;
      }
      while (this.queue.length > 0) {
        this.queue.shift()?.resolve(false);
      }
    };

    child.on("error", failPending);
    child.on("close", failPending);

    return child;
  }

  warmup() {
    this.ensureChild();
  }

  copyFile(filePath: string): Promise<boolean> {
    if (filePath.includes("\n") || filePath.includes("\r")) {
      return Promise.resolve(false);
    }

    return new Promise<boolean>((resolve) => {
      const child = this.ensureChild();
      let settled = false;
      const timer = setTimeout(() => {
        if (!settled) {
          settled = true;
          this.dispose();
          resolve(false);
        }
      }, 10_000);

      this.queue.push({
        resolve: (ok) => {
          if (!settled) {
            settled = true;
            clearTimeout(timer);
            resolve(ok);
          }
        },
      });

      try {
        child.stdin.write(`${filePath}\n`);
      } catch {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          this.dispose();
          resolve(false);
        }
      }
    });
  }

  dispose() {
    if (this.child) {
      this.child.kill();
      this.child = undefined;
    }
    while (this.queue.length > 0) {
      this.queue.shift()?.resolve(false);
    }
  }
}

let windowsWorker: WindowsClipboardWorker | undefined;

/**
 * Eagerly spawns the persistent Windows STA PowerShell clipboard worker so .NET
 * assembly loading overlaps with extension startup and rendering rather than adding
 * ~600 ms on the first screenshot.
 */
export function warmupClipboard() {
  if (process.platform === "win32") {
    windowsWorker ??= new WindowsClipboardWorker();
    windowsWorker.warmup();
  }
}

export function disposeClipboard() {
  windowsWorker?.dispose();
  windowsWorker = undefined;
}

function getStrategies(platform: NodeJS.Platform, env: NodeJS.ProcessEnv): Strategy[] {
  if (platform === "darwin") {
    return [
      {
        kind: "file",
        command: "osascript",
        args: (path) => [
          "-e",
          "on run argv",
          "-e",
          "set the clipboard to (read (POSIX file (item 1 of argv)) as «class PNGf»)",
          "-e",
          "end run",
          "--",
          path,
        ],
      },
    ];
  }

  if (platform === "win32") {
    return [
      {
        kind: "file",
        command: "powershell.exe",
        args: () => ["-STA", "-NoProfile", "-NonInteractive", "-Command", windowsOneShotCommand],
        env: (path) => ({ ...env, SOURCESHOT_CLIPBOARD_PATH: path }),
      },
    ];
  }

  const wayland: PipedStrategy = {
    kind: "pipe",
    command: "wl-copy",
    args: ["--type", "image/png"],
  };
  const x11: PipedStrategy = {
    kind: "pipe",
    command: "xclip",
    args: ["-selection", "clipboard", "-t", "image/png", "-i"],
  };
  const strategies: Strategy[] = env["WAYLAND_DISPLAY"] ? [wayland, x11] : [x11, wayland];

  if (env["WSL_DISTRO_NAME"]) {
    strategies.push({ kind: "wsl" });
  }

  return strategies;
}

function runCommand(
  command: string,
  args: string[],
  options: { input?: Buffer; env?: NodeJS.ProcessEnv } = {},
) {
  return new Promise<{ ok: boolean; stdout: string }>((resolve) => {
    const child = spawn(command, args, {
      env: options.env,
      stdio: [options.input ? "pipe" : "ignore", "pipe", "ignore"],
      windowsHide: true,
    });
    const chunks: Buffer[] = [];
    child.stdout?.on("data", (chunk: Buffer) => chunks.push(chunk));
    child.on("error", () => resolve({ ok: false, stdout: "" }));
    child.on("close", (code) =>
      resolve({ ok: code === 0, stdout: Buffer.concat(chunks).toString("utf8").trim() }),
    );

    if (options.input) {
      child.stdin?.end(options.input);
    }
  });
}

async function runWithTempPng(png: Buffer, task: (path: string) => Promise<boolean>) {
  const path = join(tmpdir(), `sourceshot-${process.pid}-${randomUUID()}.png`);
  await writeFile(path, png);

  try {
    return await task(path);
  } finally {
    await unlink(path).catch(() => {});
  }
}

export async function copyPngToClipboard(png: Buffer): Promise<void> {
  if (process.platform === "win32") {
    windowsWorker ??= new WindowsClipboardWorker();
    const fastCopied = await runWithTempPng(png, (path) => windowsWorker!.copyFile(path));
    if (fastCopied) {
      return;
    }
  }

  for (const strategy of getStrategies(process.platform, process.env)) {
    if (strategy.kind === "pipe") {
      const result = await runCommand(strategy.command, strategy.args, { input: png });
      if (result.ok) {
        return;
      }
      continue;
    }

    if (strategy.kind === "file") {
      const copied = await runWithTempPng(png, async (path) => {
        const result = await runCommand(strategy.command, strategy.args(path), {
          env: strategy.env?.(path),
        });
        return result.ok;
      });
      if (copied) {
        return;
      }
      continue;
    }

    const copied = await runWithTempPng(png, async (linuxPath) => {
      const converted = await runCommand("wslpath", ["-w", linuxPath]);
      if (!converted.ok || !converted.stdout) {
        return false;
      }
      const result = await runCommand(
        "powershell.exe",
        ["-STA", "-NoProfile", "-NonInteractive", "-Command", windowsOneShotCommand],
        {
          env: { ...process.env, SOURCESHOT_CLIPBOARD_PATH: converted.stdout },
        },
      );
      return result.ok;
    });
    if (copied) {
      return;
    }
  }

  const hint =
    process.platform === "linux"
      ? "Install wl-copy (Wayland) or xclip (X11) to enable image clipboard support."
      : "No supported system image clipboard helper was available.";

  throw new Error(`Could not copy screenshot to clipboard. ${hint}`);
}
