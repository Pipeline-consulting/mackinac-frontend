/**
 * Find-in-conversation matching (PIP-1419). Pure text in, positions out; the
 * DOM side (reading text nodes, painting highlights) is in `chatSearchDom.ts`.
 *
 * The conversation arrives as text segments in reading order (one per DOM text
 * node). Segments that sit in the same block (a paragraph, a list item, a table
 * cell) read as one run, so a term split by inline markup still matches
 * ("tort **threshold**"). A match never crosses from one block into another.
 */

export interface SearchSegment {
  text: string;
  /** Segments with the same block id are read as continuous text. */
  block: number;
}

/** A match: [start, end) positions inside segments, end exclusive. */
export interface SearchHit {
  startSegment: number;
  startOffset: number;
  endSegment: number;
  endOffset: number;
}

/** A one-letter search in a long chat would paint thousands of marks. */
export const MAX_HITS = 2000;

/** Lowercase one character without changing the text's length ("İ" would). */
function lowerChar(char: string): string {
  const lower = char.toLowerCase();
  return lower.length === char.length ? lower : char;
}

/** Trim, collapse whitespace and lowercase, the way the text is read. */
export function normalizeQuery(query: string): string {
  let out = "";
  const trimmed = query.trim();
  for (let i = 0; i < trimmed.length; i += 1) {
    const char = trimmed[i];
    if (/\s/.test(char)) {
      if (!out.endsWith(" ")) out += " ";
    } else {
      out += lowerChar(char);
    }
  }
  return out;
}

/**
 * Every non-overlapping, case-insensitive match of `query`, in reading order.
 * Whitespace runs read as one space, so "tort  threshold" and a line break
 * between the words both match "tort threshold".
 */
export function findHits(
  segments: readonly SearchSegment[],
  query: string,
  max = MAX_HITS
): { hits: SearchHit[]; capped: boolean } {
  const needle = normalizeQuery(query);
  if (!needle) return { hits: [], capped: false };

  // The text as read, and for each character where it came from. Built from
  // pieces with the last character tracked by hand: testing the end of a string
  // being grown one character at a time rebuilds it on every call.
  const pieces: string[] = [];
  let lastChar = "";
  const segmentOf: number[] = [];
  const offsetOf: number[] = [];
  let lastBlock: number | null = null;
  segments.forEach((segment, index) => {
    if (lastBlock !== null && segment.block !== lastBlock && lastChar !== "\n") {
      // A block boundary: no query (which has no line break) can match across it.
      pieces.push("\n");
      lastChar = "\n";
      segmentOf.push(-1);
      offsetOf.push(0);
    }
    lastBlock = segment.block;
    // By UTF-16 unit, so every position in `haystack` lines up with the DOM
    // offset it came from (an emoji is two units in both).
    for (let offset = 0; offset < segment.text.length; offset += 1) {
      const char = segment.text[offset];
      if (/\s/.test(char)) {
        if (lastChar !== "" && lastChar !== " " && lastChar !== "\n") {
          pieces.push(" ");
          lastChar = " ";
          segmentOf.push(index);
          offsetOf.push(offset);
        }
      } else {
        const lower = lowerChar(char);
        pieces.push(lower);
        lastChar = lower;
        segmentOf.push(index);
        offsetOf.push(offset);
      }
    }
  });
  const haystack = pieces.join("");

  const hits: SearchHit[] = [];
  let from = 0;
  for (;;) {
    const at = haystack.indexOf(needle, from);
    if (at === -1) break;
    if (hits.length >= max) return { hits, capped: true };
    const last = at + needle.length - 1;
    hits.push({
      startSegment: segmentOf[at],
      startOffset: offsetOf[at],
      endSegment: segmentOf[last],
      endOffset: offsetOf[last] + 1,
    });
    from = at + needle.length;
  }
  return { hits, capped: false };
}
