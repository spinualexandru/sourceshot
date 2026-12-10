import { defineConfig } from "vite-plus";

// The CLI compiles and runs against @sourceshot/core's published entry (dist/), not its
// source, so every task that resolves core builds it first.
const buildCore = "@sourceshot/core#build";

export default defineConfig({
  run: {
    tasks: {
      compile: { command: "tsc", dependsOn: [buildCore] },
      "check-types": { command: "tsc --noEmit", dependsOn: [buildCore] },
      "unit-tests": { command: "vp test run", dependsOn: [buildCore] },
    },
  },
});
