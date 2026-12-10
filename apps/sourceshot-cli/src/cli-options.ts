import { InvalidArgumentError } from "commander";

/** Match the whole decimal rather than accepting a numeric prefix, as parseFloat does. */
const decimalPattern = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i;

export function parseNumber(min: number, max: number) {
  return (value: string) => {
    const parsed = decimalPattern.test(value) ? Number(value) : Number.NaN;

    if (!(parsed >= min && parsed <= max)) {
      throw new InvalidArgumentError(`Expected a number between ${min} and ${max}.`);
    }

    return parsed;
  };
}

/** A positive whole number of pixels, or `none` for no ceiling. */
export function parseMaxWidth(value: string) {
  if (value === "none") {
    return undefined;
  }

  const parsed = /^\d+$/.test(value) ? Number(value) : 0;

  if (!Number.isSafeInteger(parsed) || parsed <= 0) {
    throw new InvalidArgumentError('Expected a positive whole number of pixels or "none".');
  }

  return parsed;
}
