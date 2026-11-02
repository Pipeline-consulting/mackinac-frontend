/**
 * Display helpers for Michigan court opinions served by `GET /documents/{uuid}`
 * (Supabase `court_opinions`). The opinion text is in `raw_data.content` in
 * these shapes, and none of them marks paragraphs with a single line break:
 * - Older opinions (HTML-derived): every inline element (an italic case name, a
 *   page marker) sits on its own line, set off by `\n \n`; a paragraph break is
 *   `\n \n \n` or more.
 * - Recent opinions (PDF-derived): hard-wrapped lines, a first-line indent where
 *   a paragraph starts, page numbers and form feeds between pages.
 * - Some HTML-derived opinions: one line per paragraph, sometimes with a blank
 *   line between, so every line break is a paragraph break.
 */
import { escapeMarkdown } from "./markdownEscape.ts";

export const COURT_OPINIONS_SOURCE = "Michigan Court Opinions";

export const COURT_OPINION_DOCUMENT_TYPE = "court_opinion";

export function isCourtOpinionDocument(
  doc: { source?: string; document_type?: string } | null | undefined
): boolean {
  if (!doc) return false;
  if ((doc.document_type || "") === COURT_OPINION_DOCUMENT_TYPE) return true;
  return (doc.source || "").trim() === COURT_OPINIONS_SOURCE;
}

type Line = { text: string; indent: number; gap: number; trailingSpace: boolean };

// A sentence, a heading colon, or a bracketed label ends a paragraph; a wrapped line does not.
const TERMINAL_RE = /[.?!:;][”"’')\]]*$|\]$/;
// Any closing punctuation, which a centered heading does not have.
const CLOSING_RE = /[.?!;,:][”"’')\]]*$/;
// Where a new paragraph can start: a capital, an opening quote or bracket, a section sign, a number.
const PARAGRAPH_OPENER_RE = /^[A-Z“"‘'([§\d*]/;
const PAGE_NUMBER_RE = /^[-–—]\s*\d{1,4}\s*[-–—]$/;
const NUMBER_ONLY_RE = /^\d{1,4}$/;
// A page number has at most three digits; a lone four-digit number is a year or an amount.
const PAGE_NUMBER_VALUE_RE = /^\d{1,3}$/;
// "*253": the page break of the printed reporter, set inside the sentence it interrupts.
const PAGE_MARKER_RE = /^\*\d+$/;
const LIST_MARKER_RE = /^(?:\(\s*[a-z0-9]{1,5}\s*\)|\d{1,2}\.|[IVX]{1,5}\.|[A-H]\.)\s+\S/;
// The item before the last one of a list: "(b) the second thing; and".
const LIST_ITEM_END_RE = /[;,]\s+(?:and|or)$/;
const MIN_INDENT = 3;
// A page number is centered or flush right; a footnote number is only indented.
const PAGE_NUMBER_INDENT = 20;
const CENTERED_INDENT = 12;
// Further right than any block quotation: a right-aligned date, name or caption.
const RIGHT_ALIGNED_INDENT = 40;
// A centered line stops this far short of the text's right edge; a quoted line runs to it.
const CENTER_MARGIN = 10;
// A line that stops this far short of the right edge is not a wrapped line: what follows it starts afresh.
const SHORT_LINE_MARGIN = 20;
const MAX_HEADING_CHARS = 100;
// Wrapped lines stop near 100 characters; a line this long is a whole paragraph.
const WRAPPED_LINE_CHARS = 140;
const UNWRAPPED_SHARE = 0.2;
// Short opinions of this shape have no long line, but every line ends with a space.
const TRAILING_SPACE_SHARE = 0.5;
// Or nearly every line ends a sentence; wrapped lines rarely do.
const SENTENCE_LINES_SHARE = 0.8;
// Single-spaced PDF text has most lines directly under each other; a blank line then means a new paragraph.
const SINGLE_SPACED_SHARE = 0.4;

type Shape = { unwrapped: boolean; fragmented: boolean; singleSpaced: boolean; rightEdge: number };

// A footnote's label joins the text after it; a page marker joins it only within a paragraph.
type Carry = "label" | "marker" | null;

/**
 * A lone number is a page number only when a form feed or the end of the text
 * follows it (or it sits on the form feed's line); elsewhere it is opinion text.
 */
function withoutPageNumbers(raw: string): string {
  const rows = raw.replace(/\r\n?/g, "\n").replace(/\t/g, "    ").split("\n");
  const pageBreakNear = (i: number) => {
    if (rows[i].includes("\f")) return true;
    for (let j = i + 1; j < rows.length; j++) {
      if (rows[j].includes("\f")) return true;
      if (rows[j].trim()) return false;
    }
    return true;
  };
  return rows
    .map((row, i) => {
      const plain = row.replace(/\f/g, "");
      const text = plain.trim();
      const indent = plain.length - plain.trimStart().length;
      const pageNumber =
        PAGE_NUMBER_RE.test(text) ||
        (PAGE_NUMBER_VALUE_RE.test(text) && indent >= PAGE_NUMBER_INDENT && pageBreakNear(i));
      if (!pageNumber) return row;
      return row.includes("\f") ? "\f" : "";
    })
    .join("\n");
}

function toLines(raw: string): { lines: Line[]; paddedBlanks: boolean } {
  const lines: Line[] = [];
  let gap = 0;
  let padded = 0;
  let empty = 0;
  for (const source of withoutPageNumbers(raw).replace(/\f/g, "\n").split("\n")) {
    const text = source.trim();
    if (!text) {
      if (source) padded++;
      else empty++;
      gap++;
      continue;
    }
    const indent = source.length - source.trimStart().length;
    lines.push({ text: text.replace(/\s+/g, " "), indent, gap, trailingSpace: /\s$/.test(source) });
    gap = 0;
  }
  // A few stray padded blank lines in a one-paragraph-per-line opinion do not make it fragmented.
  return { lines, paddedBlanks: padded > empty && padded * 5 >= lines.length };
}

function isFootnoteNumber({ text, indent }: Line): boolean {
  return NUMBER_ONLY_RE.test(text) && indent >= MIN_INDENT && indent < PAGE_NUMBER_INDENT;
}

/**
 * The first line of an indented block quotation can sit where a centered line
 * would, so what is under it decides: a line that carries on in lower case, or
 * that starts directly below it and is not set further in, is the same sentence.
 */
function runsOnToNextLine(lines: Line[], i: number): boolean {
  const next = lines[i + 1];
  if (!next) return false;
  if (/^[a-z]/.test(next.text)) return true;
  return next.gap === 0 && next.indent <= lines[i].indent;
}

/**
 * A line that stands alone: a "[Lead opinion]" label, a centered or right-aligned
 * line, or a heading in capitals or after "I." that does not sit inside a sentence.
 */
function isHeading(lines: Line[], i: number, prevHeading: boolean, shape: Shape): boolean {
  const { text, indent, gap } = lines[i];
  const prev = lines[i - 1];
  if (/^\[[^\]]{3,80}\]$/.test(text)) return true;
  if (text.length > MAX_HEADING_CHARS || TERMINAL_RE.test(text.replace(/\.$/, ""))) return false;
  const closes = CLOSING_RE.test(text);
  const hasLetters = /[A-Za-z]/.test(text);
  const centered =
    indent >= CENTERED_INDENT && text.length <= 70 && indent + text.length <= shape.rightEdge - CENTER_MARGIN;
  if (!closes && hasLetters && (indent >= RIGHT_ALIGNED_INDENT || (centered && !runsOnToNextLine(lines, i)))) {
    return true;
  }
  const standsAlone =
    !prev ||
    prevHeading ||
    TERMINAL_RE.test(prev.text) ||
    gap >= 2 ||
    (shape.singleSpaced && gap >= 1) ||
    indent - prev.indent >= MIN_INDENT ||
    // A caption's party name follows a short line; capitals in a sentence follow one that runs to the margin.
    // Every fragment of a fragmented opinion is short, so there only a long gap counts.
    (!shape.fragmented && prev.indent + prev.text.length <= shape.rightEdge - SHORT_LINE_MARGIN);
  if (!standsAlone) return false;
  const letters = text.replace(/[^A-Za-z]/g, "");
  if (letters.length >= 3 && text === text.toUpperCase() && !/\d/.test(text)) return true;
  return !closes && /^(?:[IVX]{1,5}|[A-H])\.\s+\S/.test(text);
}

function detectShape(lines: Line[], paddedBlanks: boolean): Shape {
  const share = (matches: (line: Line) => boolean, of = lines) => of.filter(matches).length / (of.length || 1);
  const lineEnds = lines.map(({ indent, text }) => indent + text.length).sort((a, b) => a - b);
  return {
    unwrapped:
      share(({ text }) => text.length > WRAPPED_LINE_CHARS) >= UNWRAPPED_SHARE ||
      share(({ trailingSpace }) => trailingSpace) >= TRAILING_SPACE_SHARE ||
      share(({ text }) => TERMINAL_RE.test(text)) >= SENTENCE_LINES_SHARE,
    // Inline elements are set off by a blank line of spaces, so a longer run of blank lines is a paragraph.
    fragmented: paddedBlanks,
    singleSpaced: share(({ gap }) => gap === 0, lines.slice(1)) >= SINGLE_SPACED_SHARE,
    rightEdge: lineEnds[Math.floor(0.9 * (lineEnds.length - 1))] ?? 0,
  };
}

function startsParagraph(
  prev: Line,
  line: Line,
  carry: Carry,
  shape: Shape,
  prevHeading: boolean,
  heading: boolean
): boolean {
  if (carry === "label" || (carry === "marker" && line.gap < 2)) return false;
  if (isFootnoteNumber(line) || prevHeading || heading) return true;
  if (shape.unwrapped && !shape.fragmented) return true;
  const prevEnds = TERMINAL_RE.test(prev.text);
  const opens = PARAGRAPH_OPENER_RE.test(line.text);
  // After a long gap the next line is a new paragraph if the last one ended a sentence (a footnote or a page
  // break can leave text that resumes in lower case), or, in a fragmented opinion, whatever it ended with.
  const longGap = line.gap >= 2 && (shape.fragmented || prevEnds);
  if (PAGE_MARKER_RE.test(line.text)) return longGap;
  if (longGap) return true;
  if (shape.singleSpaced && line.gap >= 1 && prevEnds && opens) return true;
  if (LIST_MARKER_RE.test(line.text) && (prevEnds || LIST_ITEM_END_RE.test(prev.text))) return true;
  if (!prevEnds && line.gap < 1) return false;
  return line.indent - prev.indent >= MIN_INDENT;
}

/** HTML-derived text puts spaces inside parentheses and before a citation's closing punctuation. */
function tidy(paragraph: string): string {
  return paragraph
    .replace(/\(\s+/g, "(")
    .replace(/\s+\)/g, ")")
    .replace(/([\d)\]])\s+([;,])(?=\s|$)/g, "$1$2")
    // Not the first dot of an ellipsis (". . .").
    .replace(/([\d)\]])\s+\.(?=$|\s(?!\.))/g, "$1.");
}

/**
 * Opinion text -> Markdown paragraphs. Text is never reordered, and the only
 * text removed is a page number: a dashed number ("-3-"), or a bare number of
 * one to three digits indented 20 or more columns that sits next to a form feed
 * or ends the text. Lines of one paragraph are joined with a space. Page markers
 * (*253) stay where the page turned, inside the sentence.
 */
export function formatCourtOpinionText(raw?: string | null): string {
  const { lines, paddedBlanks } = toLines(String(raw || ""));
  const shape = detectShape(lines, paddedBlanks);
  const headings: boolean[] = [];
  const paragraphs: string[][] = [];
  let carry: Carry = null;
  lines.forEach((line, i) => {
    headings[i] = isHeading(lines, i, headings[i - 1] ?? false, shape);
    if (i === 0 || startsParagraph(lines[i - 1], line, carry, shape, headings[i - 1], headings[i])) {
      paragraphs.push([line.text]);
    } else {
      paragraphs[paragraphs.length - 1].push(line.text);
    }
    // After a blank run, a lone number is a footnote's label (a reference inside a paragraph has none).
    const footnoteLabel = shape.fragmented && NUMBER_ONLY_RE.test(line.text) && line.gap >= 2;
    carry = isFootnoteNumber(line) || footnoteLabel ? "label" : PAGE_MARKER_RE.test(line.text) ? "marker" : null;
  });
  return paragraphs
    .map((parts) => tidy(parts.join(" ")))
    .map(escapeMarkdown)
    .join("\n\n");
}
