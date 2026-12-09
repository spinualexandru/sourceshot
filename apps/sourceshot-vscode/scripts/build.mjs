import { copyFile, cp, mkdir, rm } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import * as esbuild from "esbuild";

const scriptDir = dirname(fileURLToPath(import.meta.url));
const extensionDir = resolve(scriptDir, "..");
const distDir = join(extensionDir, "dist");
const assetsDir = join(distDir, "assets");
const fontsOutDir = join(assetsDir, "fonts");

const require = createRequire(import.meta.url);
const resvgWasmSrc = require.resolve("@resvg/resvg-wasm/index_bg.wasm");
const renderPackageJson = require.resolve("@sourceshot/render/package.json");
const fontsSrcDir = join(dirname(renderPackageJson), "assets", "fonts");

const watch = process.argv.includes("--watch");
const sourcemap = process.argv.includes("--sourcemap") || watch;

async function copyRuntimeAssets() {
  await mkdir(fontsOutDir, { recursive: true });
  await cp(fontsSrcDir, fontsOutDir, { recursive: true });
  await copyFile(resvgWasmSrc, join(assetsDir, "resvg.wasm"));
}

/** @type {import("esbuild").BuildOptions} */
const buildOptions = {
  entryPoints: [join(extensionDir, "src", "extension.ts")],
  outfile: join(distDir, "extension.cjs"),
  bundle: true,
  conditions: ["source"],
  platform: "node",
  format: "cjs",
  target: "node20",
  external: ["vscode"],
  minify: !watch,
  sourcemap,
  logLevel: "info",
  banner: {
    js: 'const __sourceshotImportMetaUrl = require("node:url").pathToFileURL(__filename).href;',
  },
  define: {
    "process.env.NODE_ENV": '"production"',
    "import.meta.url": "__sourceshotImportMetaUrl",
  },
};

await rm(distDir, { recursive: true, force: true });
await copyRuntimeAssets();

if (watch) {
  const context = await esbuild.context(buildOptions);
  await context.watch();
} else {
  await esbuild.build(buildOptions);
}
