# Change Log

All notable changes to the **SourceShot** VS Code extension are documented in this file.

## [0.1.0] - 2026-12-09

### Added

- Top-right editor title camera icon (`sourceshot.screenshot`) to capture selected code or the entire open file.
- Editor context menu **Screenshot** action for selected code or the full file.
- File Explorer context menu **Screenshot** action (`sourceshot.screenshotFile`) for any source file.
- Brief full-viewport camera flash effect directly in the editor with no intermediary screens or preview tabs.
- Universal WebAssembly PNG rendering (`@pierre/highlights`, `satori`, `@resvg/resvg-wasm`) with bundled JetBrains Mono fonts.
- Cross-platform PNG clipboard support for Windows, macOS, Linux (Wayland/X11), and WSL.
- Theme picker command (`SourceShot: Select Theme`) and full configuration settings (`theme`, `shutterEffect`, `dedentSelection`, `scale`, `viewport`, `maxWidth`, `grain`).
