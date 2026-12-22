# Change Log

All notable changes to the **SourceShot** VS Code extension are documented in this file.

## [0.2.0] - 2026-12-22

### Added

- Six new themes: `midnight`, `forest`, `ember`, `sunset`, `lavender`, and `catppuccin-mocha`.

### Changed

- The code card now looks like liquid glass, with a rim that bends the background behind it and catches the light.
- Backgrounds are softer and more blurred, so they distract less from the code.
- Syntax colors are retuned for each theme, so code fits its background and stays readable.
- Images are now drawn entirely by SourceShot's own renderer, and Satori is no longer used.

## [0.1.1] - 2026-12-11

### Changed

- Faster captures, with a renderer that keeps the editor responsive while it works.
- The bundled WebAssembly is compressed to make the download smaller.

## [0.1.0] - 2026-12-09

### Added

- Top-right editor title camera icon (`sourceshot.screenshot`) to capture selected code or the entire open file.
- Editor context menu **Screenshot** action for selected code or the full file.
- File Explorer context menu **Screenshot** action (`sourceshot.screenshotFile`) for any source file.
- Brief full-viewport camera flash effect directly in the editor with no intermediary screens or preview tabs.
- Universal WebAssembly PNG rendering (`@pierre/highlights`, `satori`, `@resvg/resvg-wasm`) with bundled JetBrains Mono fonts.
- Cross-platform PNG clipboard support for Windows, macOS, Linux (Wayland/X11), and WSL.
- Theme picker command (`SourceShot: Select Theme`) and full configuration settings (`theme`, `shutterEffect`, `dedentSelection`, `scale`, `viewport`, `maxWidth`, `grain`).
