import { defineConfig } from "vite-plus";

// The CLI compiles and runs against @sourceshot/core's and @sourceshot/render's published
// entries (dist/), not their source, so every task that resolves them builds them first.
const buildDeps = ["@sourceshot/core#build", "@sourceshot/render#build"];

export default defineConfig({
  run: {
    tasks: {
      compile: { command: "tsc", dependsOn: buildDeps },
      "check-types": { command: "tsc --noEmit", dependsOn: buildDeps },
      "unit-tests": { command: "vp test run", dependsOn: buildDeps },
    },
  },
});
