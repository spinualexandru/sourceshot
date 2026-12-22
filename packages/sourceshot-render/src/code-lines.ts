import { type ThemedToken, codeTabSize } from "@sourceshot/core";
import stringWidth from "string-width";

export type CodeSpan = { text: string; color: string; bold: boolean; italic: boolean };
export type CodeLine = { spans: CodeSpan[]; columns: number };

const graphemes = new Intl.Segmenter(undefined, { granularity: "grapheme" });

/**
 * Monospace cells each user-perceived character advances: two for East Asian Wide and
 * Fullwidth text and emoji, zero for a lone combining mark, one otherwise. Measuring,
 * tab expansion and clipping all walk the same graphemes, so they can never disagree.
 */
function* cells(text: string) {
  for (const { segment } of graphemes.segment(text)) {
    yield { grapheme: segment, width: stringWidth(segment) };
  }
}

/** Monospace cells a single code point advances, measured the same way as `cells`. */
export function charWidth(codePoint: number) {
  return stringWidth(String.fromCodePoint(codePoint));
}

/**
 * Expands tabs to spaces ourselves rather than leaving them to a text renderer, so the
 * measured column count and the rendered text can never disagree.
 *
 * `visible` is the column after the last non-whitespace character, which is what the
 * card is sized against — trailing whitespace is invisible and must not widen it.
 */
function expandTabs(content: string, startColumn: number) {
  let text = "";
  let column = startColumn;
  let visible = 0;

  for (const { grapheme, width } of cells(content)) {
    if (grapheme === "\t") {
      const tabWidth = codeTabSize - (column % codeTabSize);
      text += " ".repeat(tabWidth);
      column += tabWidth;
      continue;
    }

    text += grapheme;
    column += width;

    if (!/^\s+$/u.test(grapheme)) {
      visible = column;
    }
  }

  return { text, column, visible };
}

export function toCodeLines(tokens: ThemedToken[][], fallbackColor: string): CodeLine[] {
  return tokens.map((line) => {
    const spans: CodeSpan[] = [];
    let column = 0;
    let visible = 0;

    for (const token of line) {
      const expanded = expandTabs(token.content, column);
      column = expanded.column;

      if (expanded.visible > 0) {
        visible = expanded.visible;
      }

      if (!expanded.text) {
        continue;
      }

      spans.push({
        text: expanded.text,
        color: token.color ?? fallbackColor,
        bold: token.bold ?? false,
        italic: token.italic ?? false,
      });
    }

    return { spans, columns: visible };
  });
}

/**
 * Drops the blank lines a trailing newline leaves behind.
 *
 * Ending a file with a newline is a convention, not content, and rendering the empty
 * line the highlighter reports for it leaves an unbalanced gap under the last line of code.
 */
export function trimTrailingBlankLines(lines: readonly CodeLine[]): CodeLine[] {
  let end = lines.length;

  while (end > 1 && lines[end - 1].columns === 0) {
    end -= 1;
  }

  return lines.slice(0, end);
}

export function maxColumns(lines: readonly CodeLine[]) {
  return lines.reduce((widest, line) => Math.max(widest, line.columns), 0);
}

/**
 * Drops the part of each line that falls outside the card.
 *
 * Overflowing text is invisible behind the card's `overflow: hidden`, and emitting it
 * anyway both bloats the SVG with unused glyph outlines and pushes resvg into a
 * geometry panic once the overhang gets large enough.
 */
export function clipLines(lines: readonly CodeLine[], limit: number): CodeLine[] {
  if (!Number.isFinite(limit)) {
    return [...lines];
  }

  // A couple of columns of slack keeps the partially visible glyph at the edge.
  const budget = Math.max(1, Math.ceil(limit) + 2);

  return lines.map((line) => {
    if (line.columns <= budget) {
      return line;
    }

    const spans: CodeSpan[] = [];
    let column = 0;

    for (const span of line.spans) {
      let text = "";

      for (const { grapheme, width } of cells(span.text)) {
        // Whole graphemes only: half a wide character or a mark without its base is never drawn.
        if (column + width > budget) {
          break;
        }
        text += grapheme;
        column += width;
      }

      if (text) {
        spans.push({ ...span, text });
      }

      if (text.length < span.text.length) {
        break;
      }
    }

    return { spans, columns: column };
  });
}
