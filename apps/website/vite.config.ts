import { type Plugin, defineConfig } from "vite-plus";
// Imported by path, not as @sourceshot/core: the config runs in Node before any build,
// where the package would resolve to core's (possibly unbuilt) dist.
import { getBackdropCss } from "../../packages/sourceshot-core/src/backdrop.ts";
import { defaultTheme, getTheme } from "../../packages/sourceshot-core/src/theme-definitions.ts";

/**
 * Paints the page in the default theme before any script runs, from the same registry
 * the app applies at runtime, so style.css carries no palette of its own.
 */
function defaultThemePalette(): Plugin {
  const { appearance, variables } = getTheme(defaultTheme);
  const properties = { ...variables, "--backdrop": getBackdropCss(defaultTheme) };
  const declarations = Object.entries(properties).map(([name, value]) => `${name}: ${value};`);

  return {
    name: "sourceshot:default-theme-palette",
    transformIndexHtml: () => [
      {
        tag: "style",
        attrs: { "data-theme": defaultTheme },
        children: `:root { color-scheme: ${appearance}; ${declarations.join(" ")} }`,
        injectTo: "head",
      },
    ],
  };
}

export default defineConfig({
  base: "/sourceshot/",
  // Resolve @sourceshot/core to its TypeScript source so dev + HMR work across the
  // workspace boundary without a prior build step.
  resolve: { conditions: ["source"] },
  plugins: [defaultThemePalette()],
});
