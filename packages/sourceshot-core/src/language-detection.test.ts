import { describe, expect, it } from "vite-plus/test";
import { detectCodeLanguage, resolveCodeLanguage } from "./language-detection.ts";

describe("detectCodeLanguage", () => {
  it.each([
    // Empty input stays on the website's default.
    ["empty", "", "typescript"],
    ["whitespace only", "  \n\t\n", "typescript"],

    // JSON parses before any heuristic runs.
    ["JSON object", '{ "name": "sourceshot", "private": true }', "json"],
    ["JSON array", "[1, 2, 3]", "json"],
    ["invalid JSON falls through", "{ name: 1 }", "typescript"],

    // Markup.
    ["HTML document", "<!doctype html>\n<html><body></body></html>", "html"],
    ["HTML fragment", '<div class="card">\n  <p>Hello</p>\n</div>', "html"],
    ["JSX with className", 'const App = () => <div className="app">{name}</div>;', "jsx"],
    ["JSX component", "export default function App() {\n  return <Header />;\n}", "jsx"],
    [
      "TSX with typed props",
      "type Props = { name: string };\nconst App = ({ name }: Props) => <div className={name}>{name}</div>;",
      "tsx",
    ],
    ["JSX without HTML-like tags", "const el = <Foo.Bar>{x}</Foo.Bar>;", "jsx"],

    // Markdown.
    ["Markdown heading", "# Title\n\nSome text.", "markdown"],
    ["Markdown list", "- one\n- two\n- three", "markdown"],
    ["Markdown ordered list", "1. first\n2. second", "markdown"],
    ["Markdown quote", "> quoted text", "markdown"],
    ["Markdown table", "| a | b |\n| - | - |", "markdown"],
    ["Markdown fenced code", "Intro\n```ts\nconst a = 1;\n```", "markdown"],

    // Go and Rust.
    ["Go package", 'package main\n\nimport "fmt"\n\nfunc main() {\n\tfmt.Println("hi")\n}', "go"],
    ["Go function", "func add(a int, b int) int {\n\treturn a + b\n}", "go"],
    ["Rust main", 'fn main() {\n    println!("hello");\n}', "rust"],
    ["Rust impl", "impl Display for Point {\n}", "rust"],
    ["Rust let mut", "let mut total = 0;", "rust"],

    // Python.
    ["Python def", "def greet(name):\n    return name", "python"],
    ["Python from import", "from os import path", "python"],
    ["Python import", "import os\nimport sys", "python"],
    ["Python dotted import with alias", "import numpy.linalg as la", "python"],
    ["Python import list with comment", "import os, sys  # stdlib", "python"],
    ["Python relative import", "from .models import User", "python"],
    ["Python class", "class Point:\n    pass", "python"],
    ["Python print", 'print("hello")', "python"],
    ["Python block", "for item in items:\n    total += item", "python"],
    ["Python comment before def", "# comment\ndef f():\n    return 1", "python"],
    ["Python docstring comment block", "# Utilities\n# More notes\nimport os\n", "python"],
    ["Python comment before class", "#!/usr/bin/env python\nclass A(Base):\n    pass", "python"],

    // TypeScript.
    ["type-only import", "import type { Foo } from './foo'", "typescript"],
    ["type-only import with default", 'import type Foo from "./foo";', "typescript"],
    ["interface", "interface User {\n  id: number;\n}", "typescript"],
    ["type alias", "type Id = string | number;", "typescript"],
    ["enum", "enum Color { Red, Green }", "typescript"],
    ["as const", "const sizes = ['s', 'm'] as const;", "typescript"],
    ["satisfies", "const config = {} satisfies Config;", "typescript"],
    ["annotated parameter", "function f(a: string) {\n  return a;\n}", "typescript"],
    ["typed variable", "let count: number = 0;", "typescript"],

    // CSS.
    ["CSS rule", ".card {\n  color: red;\n}", "css"],
    ["CSS media query", "@media (max-width: 600px) {\n  body { margin: 0 }\n}", "css"],
    ["CSS element selector", "body {\n  margin: 0;\n}", "css"],

    // JavaScript.
    ["JavaScript const", "const total = items.reduce((sum, x) => sum + x, 0);", "javascript"],
    ["JavaScript ES import", "import React from 'react';\nconst a = 1;", "javascript"],
    ["JavaScript named import", "import { useState } from 'react';", "javascript"],
    ["JavaScript side-effect import", "import './styles.css';", "javascript"],
    ["JavaScript namespace import", "import * as path from 'node:path';", "javascript"],
    ["JavaScript function", "function hello() {\n  return 'hi';\n}", "javascript"],

    // Nothing recognisable.
    ["prose", "hello world", "typescript"],
  ] as const)("%s → %s", (_, code, language) => {
    expect(detectCodeLanguage(code)).toBe(language);
  });
});

describe("resolveCodeLanguage", () => {
  it("keeps an explicit language", () => {
    expect(resolveCodeLanguage("def f():\n  pass", "rust")).toBe("rust");
  });

  it("detects auto from the content", () => {
    expect(resolveCodeLanguage("def f():\n  pass", "auto")).toBe("python");
  });
});
