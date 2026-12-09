#!/usr/bin/env node

import { Command, Option } from "commander";
import { defaultTheme, languageOptions, themeOptions } from "@sourceshot/core";
import manifest from "../package.json" with { type: "json" };
import { type ShotOptions, runShot } from "./commands/shot.ts";
import { parseMaxWidth, parseNumber } from "./cli-options.ts";
import { CliError } from "./errors.ts";
import { defaultGrainStrength } from "@sourceshot/render";

const program = new Command()
  .name("sourceshot")
  .description("Render source code to a PNG snapshot")
  .version(manifest.version)
  .argument("[file]", "source file to render; omit to read stdin")
  .option("-o, --output <path>", "output PNG path")
  .addOption(
    new Option("--stdout", "write PNG bytes to stdout instead of a file").conflicts("copy"),
  )
  .option("--copy", "also copy the PNG to the system clipboard")
  .addOption(
    new Option("-t, --theme <theme>", "theme")
      .choices(themeOptions.map((option) => option.value))
      .default(defaultTheme),
  )
  .addOption(
    new Option("-l, --lang <language>", "language")
      .choices(languageOptions.map((option) => option.value))
      .default("auto"),
  )
  .addOption(
    new Option("-s, --scale <number>", "pixel ratio (default: automatic)").argParser(
      parseNumber(0.1, 8),
    ),
  )
  .addOption(
    new Option("--viewport <px>", "simulated viewport width, controls padding and clamps")
      .argParser(parseNumber(320, 8192))
      .default(1280),
  )
  .addOption(
    // Left unset, the ceiling is "none"; Commander only prints defaults that are defined.
    new Option(
      "--max-width <px|none>",
      'card width ceiling; 1126 matches the website (default: "none")',
    ).argParser(parseMaxWidth),
  )
  .addOption(
    new Option("--grain <0..1>", "film grain strength")
      .argParser(parseNumber(0, 1))
      .default(defaultGrainStrength),
  )
  .option("--debug-svg <path>", "also write the intermediate SVG")
  .showHelpAfterError()
  // Commander exits 1 on a usage error; align it with the CLI's exit code table.
  .exitOverride((error) => process.exit(error.exitCode === 0 ? 0 : 2))
  // Commander has validated every option (choices, ranges, conflicts) before this runs,
  // so bad flags fail fast without waiting on stdin.
  .action((file: string | undefined, options: ShotOptions) => runShot(file, options));

// Reading stdin is a first-class mode, so only show help when there is nothing to read.
if (process.argv.length === 2 && process.stdin.isTTY) {
  program.outputHelp();
  process.exit(2);
}

try {
  await program.parseAsync();
} catch (error: unknown) {
  if (error instanceof CliError) {
    console.error(error.message);
    process.exitCode = error.exitCode;
  } else {
    console.error(error instanceof Error ? (error.stack ?? error.message) : String(error));
    process.exitCode = 1;
  }
}
