import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { expect, it } from "vite-plus/test";

it("renders a one-line snippet to PNG at the default scale", () => {
  // Exercise the native rasterizer in a child so an abort is reported as a test failure.
  const cli = fileURLToPath(new URL("../index.ts", import.meta.url));
  const result = spawnSync(process.execPath, [cli, "--stdout"], { input: "const a = 1;\n" });

  expect(result.status, result.stderr.toString()).toBe(0);
  expect(result.stdout.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a");
});
