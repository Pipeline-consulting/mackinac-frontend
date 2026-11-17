/**
 * In-document search over HTML text (PIP-1381).
 *
 * A phrase is found even when a link or a bit of formatting sits inside it:
 * "MCL 18.1364 and 18.1364a" is one match although each section is its own
 * link. Text is joined across inline tags only; a paragraph, heading, cell or
 * line break ends the stretch, so a match never runs from one block into the
 * next. A match that crosses a tag is marked piece by piece, all pieces with the
 * same match number, so the tags stay well formed.
 *
 * The count is the number of matches that were marked, so the "n of N" beside the
 * search box and the marks on the page always agree.
 *
 * Entities are matched as the character they show: "MCL&nbsp;18.1364" is found by
 * "MCL 18.1364", and a mark never starts or ends inside an entity, so a search for
 * "nbsp" or "amp" cannot break one.
 */
import { htmlParts } from "./htmlParts.ts";
import { ENTITY, entityChar } from "./htmlText.ts";

/** Tags that sit inside a line of text. Any other tag ends the stretch being matched. */
const INLINE_TAGS = new Set([
  "a", "abbr", "b", "bdi", "big", "cite", "code", "del", "dfn", "em", "font", "i", "ins",
  "kbd", "mark", "q", "s", "small", "span", "strike", "strong", "sub", "sup", "time", "u", "var",
]);
/** Text inside these is never shown, so never searched. */
const HIDDEN_TAGS = new Set(["script", "style"]);

export const MATCH_CLASS = "bg-yellow-200 dark:bg-yellow-900";
export const CURRENT_MATCH_CLASS = "bg-amber-400 dark:bg-amber-600";

export interface SearchMatch {
  start: number;
  end: number;
}

function searchPattern(query: string): RegExp {
  return new RegExp(query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi");
}

/** Where a query occurs in a text, case-insensitively. */
export function findSearchMatches(text: string, query: string): SearchMatch[] {
  if (!query || !text) return [];
  return Array.from(text.matchAll(searchPattern(query)), (match) => ({
    start: match.index ?? 0,
    end: (match.index ?? 0) + match[0].length,
  }));
}

/** What an entity the table does not know reads as: one unit that no typed query matches. */
const UNKNOWN_ENTITY = "\uFFFC";

/**
 * A text node as the reader sees it, with where each character starts in the
 * raw text (and its end at the last index), so a match maps back to whole
 * entities. An entity the table does not know is one opaque unit, so a search
 * for its letters ("rsquo", "quo", "r") never lands inside it.
 */
function searchableText(raw: string): { text: string; at: number[] } {
  let text = "";
  const at: number[] = [];
  let last = 0;
  const copy = (from: number, to: number) => {
    for (let i = from; i < to; i += 1) {
      text += raw[i] === "\u00a0" ? " " : raw[i];
      at.push(i);
    }
  };
  for (const match of raw.matchAll(ENTITY)) {
    const char = entityChar(match) ?? UNKNOWN_ENTITY;
    const index = match.index ?? 0;
    copy(last, index);
    for (const unit of char.split("")) {
      text += unit;
      at.push(index);
    }
    last = index + match[0].length;
  }
  copy(last, raw.length);
  at.push(raw.length);
  return { text, at };
}

type Part =
  | { kind: "text"; value: string }
  | { kind: "other"; value: string; boundary: boolean };

/**
 * Mark every match of the query in an HTML string. `firstNumber` is the
 * number of its first match, for a page that marks several pieces in turn
 * (a title, then a byline, then the body).
 */
export function highlightHtml(
  html: string,
  query: string,
  currentMatchIndex: number,
  firstNumber = 0
): { html: string; count: number } {
  if (!query || !html) return { html, count: 0 };

  const parts: Part[] = [];
  let hidden = 0;
  for (const part of htmlParts(html)) {
    if (part.kind === "comment") {
      parts.push({ kind: "other", value: part.value, boundary: false });
    } else if (part.kind === "tag") {
      const tag = part.tag;
      if (tag && HIDDEN_TAGS.has(tag.name)) hidden = Math.max(0, hidden + (tag.closing ? -1 : 1));
      parts.push({ kind: "other", value: part.value, boundary: !tag || !INLINE_TAGS.has(tag.name) });
    } else {
      parts.push(
        hidden > 0
          ? { kind: "other", value: part.value, boundary: false }
          : { kind: "text", value: part.value }
      );
    }
  }

  const marked = parts.map((part) => part.value);
  const pattern = searchPattern(query);
  let count = 0;

  const markStretch = (indexes: number[]) => {
    if (indexes.length === 0) return;
    const shown = indexes.map((i) => searchableText(parts[i].value));
    const text = shown.map((piece) => piece.text).join("");
    const matches = Array.from(text.matchAll(pattern), (match) => ({
      start: match.index ?? 0,
      end: (match.index ?? 0) + match[0].length,
      number: firstNumber + count++,
    }));
    if (matches.length === 0) return;

    let offset = 0;
    let first = 0;
    indexes.forEach((i, piece) => {
      const value = parts[i].value;
      const { text: pieceText, at } = shown[piece];
      // Positions below are in the shown text; `at` turns them into raw ones.
      const from = offset;
      const to = offset + pieceText.length;
      offset = to;
      // Matches are in order; skip those that ended before this piece of text.
      while (first < matches.length && matches[first].end <= from) first += 1;
      let out = "";
      let cursor = 0;
      for (let m = first; m < matches.length && matches[m].start < to; m += 1) {
        const start = at[Math.max(matches[m].start, from) - from];
        const end = at[Math.min(matches[m].end, to) - from];
        const cls = matches[m].number === currentMatchIndex ? CURRENT_MATCH_CLASS : MATCH_CLASS;
        out +=
          value.slice(cursor, start) +
          `<mark data-search-match="${matches[m].number}" class="${cls}">${value.slice(start, end)}</mark>`;
        cursor = end;
      }
      marked[i] = out + value.slice(cursor);
    });
  };

  let stretch: number[] = [];
  parts.forEach((part, i) => {
    if (part.kind === "text") {
      stretch.push(i);
    } else if (part.boundary) {
      markStretch(stretch);
      stretch = [];
    }
  });
  markStretch(stretch);

  return { html: marked.join(""), count };
}

const MARK_OPEN = /<mark data-search-match="(\d+)" class="[^"]*">/g;

/**
 * HTML from `highlightHtml` with another match as the current one, without
 * searching again: only the marks' classes change, so moving to the next or
 * previous match does not re-read the whole document.
 */
export function withCurrentMatch(html: string, currentMatchIndex: number): string {
  return html.replace(MARK_OPEN, (_mark, number: string) => {
    const cls = Number(number) === currentMatchIndex ? CURRENT_MATCH_CLASS : MATCH_CLASS;
    return `<mark data-search-match="${number}" class="${cls}">`;
  });
}
