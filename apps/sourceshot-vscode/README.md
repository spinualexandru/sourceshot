# SourceShot for Visual Studio Code

Turn source code into clean, shareable PNG snapshots straight to your clipboard — right inside VS Code.

Powered by [SourceShot](https://spinualexandru.github.io/sourceshot) and [Highlights](https://diffs.com/docs#highlights) from Pierre. Everything renders locally with bundled WebAssembly — no browser, external server, or native binary dependencies required.

## Ways to capture

1. **Editor Title Camera Icon** — Select code (or leave nothing selected to capture the entire file) and click the **camera icon** (`$(device-camera)`) in the top-right editor toolbar. A camera shutter effect renders and the PNG snapshot is copied to your clipboard.
2. **Editor Right-Click Menu** — Select code (or leave nothing selected to capture the entire file), right-click in the editor, and choose **Screenshot**.
3. **File Explorer Right-Click Menu** — Right-click any source file in the File Explorer and choose **Screenshot**.

## Features

- **Instant clipboard capture** across Windows, macOS, Linux (Wayland `wl-copy` / X11 `xclip`), and WSL
- **Camera flash feedback** — brief, non-intrusive full-viewport camera flash directly in the editor (no preview tabs or intermediary screens)
- **Smart selection handling** — automatically strips common leading indentation when capturing selected blocks (configurable)
- **Ten built-in themes** — `mono`, `mono-dark`, `peach`, `ocean`, `midnight`, `forest`, `ember`, `sunset`, `lavender`, `catppuccin-mocha`, plus `auto` (tracks VS Code light/dark mode)
- **80+ languages** — resolves VS Code language IDs, file extensions, well-known filenames (`Dockerfile`, `Makefile`, `CMakeLists.txt`), and content-based detection

## Extension Settings

| Setting                      | Default   | Description                                                                         |
| ---------------------------- | --------- | ----------------------------------------------------------------------------------- |
| `sourceshot.theme`           | `"auto"`  | Snapshot color theme (`auto` or any theme ID above).                                |
| `sourceshot.shutterEffect`   | `"flash"` | Visual camera flash (`flash`, `none`).                                              |
| `sourceshot.dedentSelection` | `true`    | Strip common leading indentation when screenshotting selected code.                 |
| `sourceshot.scale`           | `null`    | Pixel ratio multiplier (`0.5`–`4`), or `null` for SourceShot's automatic 1–2× ramp. |
| `sourceshot.viewport`        | `1280`    | Simulated viewport width controlling snapshot frame padding.                        |
| `sourceshot.maxWidth`        | `null`    | Maximum card width in pixels (`null` for unbounded, `1126` to match the website).   |
| `sourceshot.grain`           | `0.35`    | Film grain strength (`0`–`1`).                                                      |

## Commands

- **SourceShot: Screenshot** (`sourceshot.screenshot`) — Capture selected code or the full active file to the clipboard.
- **SourceShot: Select Theme** (`sourceshot.selectTheme`) — Pick a SourceShot theme from the Quick Pick menu.

## Linux Clipboard Requirements

On Linux, SourceShot copies PNG images using `wl-copy` (Wayland) or `xclip` (X11). Install whichever matches your session:

```bash
# Wayland
sudo apt install wl-clipboard

# X11
sudo apt install xclip
```

## License

MIT — bundles JetBrains Mono under the SIL Open Font License (`dist/assets/fonts/OFL.txt`) and `@resvg/resvg-wasm` under MPL-2.0.
