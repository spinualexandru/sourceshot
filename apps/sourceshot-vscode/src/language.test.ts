import { describe, expect, it } from "vite-plus/test";
import { resolveEditorLanguage } from "./language.ts";

describe("resolveEditorLanguage", () => {
  it("maps VS Code language IDs that differ from Highlights names", () => {
    expect(resolveEditorLanguage("typescriptreact", "App.tsx")).toBe("tsx");
    expect(resolveEditorLanguage("javascriptreact", "App.jsx")).toBe("jsx");
    expect(resolveEditorLanguage("shellscript", "deploy.sh")).toBe("shell");
    expect(resolveEditorLanguage("bat", "build.cmd")).toBe("batch");
    expect(resolveEditorLanguage("objective-c", "App.m")).toBe("objc");
    expect(resolveEditorLanguage("terraform", "main.tf")).toBe("hcl");
  });

  it("uses filename inference when VS Code reports plaintext", () => {
    expect(resolveEditorLanguage("plaintext", "src/main.zig")).toBe("zig");
    expect(resolveEditorLanguage("plaintext", "deploy/Dockerfile.prod")).toBe("dockerfile");
    expect(resolveEditorLanguage("plaintext", "notes.txt")).toBe("plaintext");
    expect(resolveEditorLanguage("plaintext", "README")).toBe("auto");
  });

  it("falls back to filename inference when languageId is omitted (Explorer right-click)", () => {
    expect(resolveEditorLanguage(undefined, "src/index.ts")).toBe("typescript");
    expect(resolveEditorLanguage(undefined, "CMakeLists.txt")).toBe("cmake");
    expect(resolveEditorLanguage(undefined, "unknown")).toBe("auto");
  });

  it("passes through matching SourceShot languages directly", () => {
    expect(resolveEditorLanguage("rust", undefined)).toBe("rust");
    expect(resolveEditorLanguage("python", "untitled")).toBe("python");
  });
});
