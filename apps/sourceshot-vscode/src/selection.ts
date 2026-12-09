export function normalizeLineEndings(text: string): string {
  return text.replace(/\r\n?/g, "\n");
}

/**
 * Strips the smallest common leading indentation across all non-blank lines.
 * Preserves relative indentation for selected blocks copied from deeply nested code.
 */
export function dedentCode(text: string): string {
  const normalized = normalizeLineEndings(text);
  const lines = normalized.split("\n");

  let commonPrefix: string | undefined;

  for (const line of lines) {
    if (line.trim().length === 0) {
      continue;
    }

    const match = /^[\t ]*/.exec(line);
    const indent = match ? match[0] : "";

    if (commonPrefix === undefined) {
      commonPrefix = indent;
      continue;
    }

    let i = 0;
    const limit = Math.min(commonPrefix.length, indent.length);
    while (i < limit && commonPrefix[i] === indent[i]) {
      i += 1;
    }
    commonPrefix = commonPrefix.slice(0, i);

    if (commonPrefix.length === 0) {
      break;
    }
  }

  if (!commonPrefix) {
    return normalized;
  }

  const prefixLength = commonPrefix.length;
  return lines
    .map((line) => (line.startsWith(commonPrefix) ? line.slice(prefixLength) : line.trimStart()))
    .join("\n");
}

/**
 * Simple heuristic to avoid rendering binary files (images, executables, archives)
 * when a user right-clicks a non-text file in the Explorer.
 */
export function isLikelyBinary(bytes: Uint8Array): boolean {
  const sampleLength = Math.min(bytes.length, 8192);
  let suspicious = 0;

  for (let i = 0; i < sampleLength; i += 1) {
    const byte = bytes[i];
    if (byte === 0) {
      return true;
    }
    // Control bytes other than tab (9), LF (10), VT (11), FF (12), CR (13), ESC (27)
    if (byte < 9 || (byte > 13 && byte < 32 && byte !== 27)) {
      suspicious += 1;
    }
  }

  return sampleLength > 0 && suspicious / sampleLength > 0.1;
}
