/**
 * MCL references in chat answers (PIP-1420).
 *
 * The agent names statutes two ways: as a link (`[MCL 500.3135](/regulation/<id>)`)
 * or as plain text (`(MCL 333.2221)`). Plain text never gets a link, and a link
 * can carry the wrong document: when a statute is only quoted inside another
 * document, the agent has been seen to reuse that document's URL (an AG opinion,
 * or the court case cited in the same bullet). This module links every MCL
 * reference to the statute record for its section, and repoints an MCL link that
 * opens some other document.
 *
 * Pure text in, text out. Which document holds a section comes from the caller
 * (see `useMclSectionDocs`), so nothing here touches the network.
 */
import { normalizeInternalLinks } from "./linkTransform.ts";

/** The statute record for one section, and every record that carries that section. */
export interface MclResolution {
  /** The record to link to (the canonical one when several share a section). */
  docId: string;
  /** All record ids for the section, so a correct link to another copy is kept. */
  docIds: ReadonlySet<string>;
}

/**
 * Section → record. A section mapped to `null` is known not to be in the
 * corpus; a section that is absent has not been looked up (or the lookup
 * failed) and its text is left exactly as written.
 */
export type MclDocs = ReadonlyMap<string, MclResolution | null>;

/** Lowercase: lettered sections are stored as `388.1764l`. */
export function normalizeMclSection(section: string): string {
  return section.trim().toLowerCase();
}

// `333.2221`, `388.1764l`, `205.54aa`. The first section after "MCL" may be
// short (`15.231`, `8.3a`). A later section (a range end, a list member) is
// either 3+ digits, or 1–2 digits with a letter (`8.3b`, `400.57e`), so
// "MCL 333.2221 - 5.25 percent" is not read as a range. Two trailing letters
// are the longest suffix in the corpus; a third letter fails the lookahead.
const LETTERS = String.raw`[a-zA-Z]{0,2}`;
const SECTION = String.raw`\d{1,3}\.\d{1,5}${LETTERS}(?![\w]|\.\d)`;
const SECTION_NEXT = String.raw`\d{1,3}\.(?:\d{3,5}${LETTERS}|\d{1,2}[a-zA-Z]{1,2})(?![\w]|\.\d)`;
// `333.2221–.2230`: a range end that drops the chapter, which it shares with
// the section before it. A short lettered end (`.3b`, `.57e`) is included;
// `.25` is not.
const SECTION_SHORT = String.raw`\.(?:\d{3,5}${LETTERS}|\d{1,2}[a-zA-Z]{1,2})(?![\w]|\.\d)`;
// `(1)`, `(1)(a)`, `(1)(a)(ii)`: part of the cite, not of the section number.
const SUBSECTIONS = String.raw`(?:\((?:\d{1,3}|[a-zA-Z]{1,4})\))*`;
const JOIN_WORD = String.raw`(?:to|through|thru|[\u2013\u2014-]|,|;|and|or|&)`;

const MCL_REF = new RegExp(
  String.raw`(MCLs?)` +
    // MCL 333.2221   MCL § 333.2221   MCL Section 333.2221
    String.raw`(?:\s+(?:§§?|[Ss]ections?|[Ss]ec\.)\s*|\s*§§?\s*|\s+)` +
    `(${SECTION})${SUBSECTIONS}` +
    // ...to 333.2230   ...–.2230   MCLs 333.2221, 333.2301 and § 333.2305
    String.raw`(?:\s*${JOIN_WORD}\s*(?:and\s+)?(?:MCL\s+)?(?:§§?\s*)?(?:${SECTION_NEXT}|${SECTION_SHORT})${SUBSECTIONS})*`
);

/**
 * Each section number inside a matched reference, with its subsection tail.
 * Group 1 is a full section, group 2 a short range end (`.2230`).
 */
const SECTION_TOKEN = new RegExp(`(?:(${SECTION})|(${SECTION_SHORT}))${SUBSECTIONS}`, "g");

interface SectionToken {
  section: string;
  start: number;
  end: number;
}

/** The sections in one reference, with a short range end given its chapter. */
function sectionTokens(ref: string): SectionToken[] {
  const tokens: SectionToken[] = [];
  let chapter = "";
  for (const match of ref.matchAll(SECTION_TOKEN)) {
    const start = match.index ?? 0;
    const end = start + match[0].length;
    if (match[1]) {
      chapter = match[1].slice(0, match[1].indexOf("."));
      tokens.push({ section: normalizeMclSection(match[1]), start, end });
    } else if (match[2] && chapter) {
      tokens.push({ section: normalizeMclSection(chapter + match[2]), start, end });
    }
  }
  return tokens;
}

// What must never be edited: code, existing links and images, autolinks, raw
// tags and bare URLs. Order matters: the first alternative that matches wins.
const SKIP_OR_REF = new RegExp(
  [
    // A link label may hold one level of brackets: `[MCL 333.2221 [note]](url)`.
    String.raw`(?<link>!?\[(?:[^\[\]\\]|\\.|\[(?:[^\[\]\\]|\\.)*\])*\]\((?:[^()\s]|\([^()\s]*\))*(?:\s+"[^"]*")?\))`,
    String.raw`(?<autolink><https?:\/\/[^>\s]+>)`,
    // A whole <a>…</a>: its text is already a link, and links cannot nest.
    String.raw`(?<anchor><a\b[^>]{0,2000}>[\s\S]{0,4000}?<\/a\s*>)`,
    String.raw`(?<tag><\/?[A-Za-z][^>]*>)`,
    String.raw`(?<url>https?:\/\/[^\s<>)\]]+)`,
    // `\b`, not a consumed leading character: "<b>MCL 1.2" and "[x](y)MCL 1.2"
    // must still match after the tag or link before them.
    String.raw`(?<ref>\b${MCL_REF.source})`,
  ].join("|"),
  "g"
);

const LINK_PARTS = /^!?\[((?:[^[\]\\]|\\.|\[(?:[^[\]\\]|\\.)*\])*)\]\(\s*<?([^\s>)]*(?:\([^()\s]*\)[^\s>)]*)*)>?(?:\s+"[^"]*")?\s*\)$/;
const LABEL_CITE = new RegExp(`^\\s*MCLs?(?:\\s+(?:§§?|[Ss]ections?|[Ss]ec\\.)\\s*|\\s*§§?\\s*|\\s+)(${SECTION})`);
/** Record ids are Mongo ObjectIds or UUIDs; anything else is not put in a URL. */
const SAFE_DOC_ID = /^[A-Za-z0-9_-]{1,64}$/;
const INTERNAL_DOC = /^\/(?:regulation|document)\/([^/?#\s]+)/;

const CODE_SPAN = /```[\s\S]*?(?:```|$)|`[^`\n]*`/g;

/** `fn` gets each stretch outside code, and where it starts in `text`. */
function mapOutsideCode(text: string, fn: (segment: string, offset: number) => string): string {
  let out = "";
  let last = 0;
  for (const match of text.matchAll(CODE_SPAN)) {
    const at = match.index ?? 0;
    out += fn(text.slice(last, at), last) + match[0];
    last = at + match[0].length;
  }
  return out + fn(text.slice(last), last);
}

function usable(resolution: MclResolution | null | undefined): resolution is MclResolution {
  return Boolean(resolution && SAFE_DOC_ID.test(resolution.docId));
}

function internalDocId(href: string): string | null {
  const relative = normalizeInternalLinks(href) ?? href;
  return INTERNAL_DOC.exec(relative)?.[1] ?? null;
}

function citedSection(label: string): string | null {
  const found = LABEL_CITE.exec(label.replace(/\\([[\]])/g, "$1"));
  return found ? normalizeMclSection(found[1]) : null;
}

/** The section a markdown link's label cites; none for an image. */
function linkSection(link: string | undefined): string | null {
  if (!link || link.startsWith("!")) return null;
  const parts = LINK_PARTS.exec(link);
  return parts ? citedSection(parts[1]) : null;
}

/** Every distinct section the text names, in order, outside code. */
export function extractMclSections(text: string): string[] {
  if (!text || !/MCL/.test(text)) return [];
  const sections: string[] = [];
  const seen = new Set<string>();
  const add = (section: string) => {
    const key = normalizeMclSection(section);
    if (!seen.has(key)) {
      seen.add(key);
      sections.push(key);
    }
  };
  mapOutsideCode(text, (segment) => {
    for (const match of segment.matchAll(SKIP_OR_REF)) {
      const g = match.groups ?? {};
      if (g.link) {
        const section = linkSection(g.link);
        if (section) add(section);
      } else if (g.ref) {
        for (const token of sectionTokens(g.ref)) add(token.section);
      }
    }
    return segment;
  });
  return sections;
}

/**
 * Link MCL references to their statute records.
 *
 * - Plain `MCL 333.2221` becomes a link when the section is in the corpus, and
 *   stays text when it is not (or has not been looked up).
 * - A link labelled `MCL <section>` that opens an app document which is not a
 *   record of that section is repointed to the right one. If the section is
 *   confirmed not to be in the corpus, that in-app link is dropped to plain
 *   text rather than left pointing at some other document. An external page
 *   (legislature.mi.gov) is left alone.
 * - Everything else is returned byte for byte.
 */
export function linkMclReferences(text: string, docs: MclDocs): string {
  if (!text || !/MCL/.test(text)) return text;
  // A chat re-renders every earlier answer on each streamed token; the result
  // only changes when the text or the lookups do.
  let cache = linkedByDocs.get(docs);
  if (!cache) {
    cache = new Map();
    linkedByDocs.set(docs, cache);
  }
  const cached = cache.get(text);
  if (cached !== undefined) return cached;
  const linked = link(text, docs);
  if (cache.size >= MAX_CACHED_TEXTS) cache.clear();
  cache.set(text, linked);
  return linked;
}

/**
 * An answer the reader stopped, split into its complete part and its last word.
 * The last word may be cut off ("MCL 333.22" may be the start of another
 * section), so only the complete part is looked up and linked.
 */
export function splitStoppedAnswer(text: string): [complete: string, tail: string] {
  const cut = text.search(/\S*$/);
  return [text.slice(0, cut), text.slice(cut)];
}

/** Linked text per lookup result; a new result (new map) starts a new cache. */
const linkedByDocs = new WeakMap<MclDocs, Map<string, string>>();
const MAX_CACHED_TEXTS = 500;

/** Where each line of `text` starts, for `lineOf`. */
function lineStarts(text: string): number[] {
  const starts = [0];
  for (let at = text.indexOf("\n"); at >= 0; at = text.indexOf("\n", at + 1)) starts.push(at + 1);
  return starts;
}

/** The line a position is on: the last line start at or before it. */
function lineOf(starts: number[], position: number): number {
  let low = 0;
  let high = starts.length - 1;
  while (low < high) {
    const mid = (low + high + 1) >> 1;
    if (starts[mid] <= position) low = mid;
    else high = mid - 1;
  }
  return low;
}

// A section is linked once per line (a paragraph or a bullet), at its first
// mention, and not at all when the line already links it (PIP-1070). Lines are
// counted in the whole text, so inline code does not split one, and a link
// whose label runs onto the next line is still matched whole.
function link(text: string, docs: MclDocs): string {
  const starts = lineStarts(text);
  const linkedByLine = new Map<number, Set<string>>();
  const linkedOn = (position: number) => {
    const line = lineOf(starts, position);
    let sections = linkedByLine.get(line);
    if (!sections) {
      sections = new Set();
      linkedByLine.set(line, sections);
    }
    return sections;
  };
  mapOutsideCode(text, (segment, offset) => {
    for (const match of segment.matchAll(SKIP_OR_REF)) {
      const section = linkSection(match.groups?.link);
      if (section) linkedOn(offset + (match.index ?? 0)).add(section);
    }
    return segment;
  });
  return mapOutsideCode(text, (segment, offset) =>
    segment.replace(SKIP_OR_REF, (whole, ...args) => {
      const g = args[args.length - 1] as Record<string, string | undefined>;
      const at = args[args.length - 3] as number;

      if (g.link) {
        if (g.link.startsWith("!")) return whole;
        const parts = LINK_PARTS.exec(g.link);
        const section = parts ? citedSection(parts[1]) : null;
        if (!parts || !section || !docs.has(section)) return whole;
        const docId = internalDocId(parts[2]);
        // An external page (legislature.mi.gov) is a statute link of its own.
        if (!docId) return whole;
        const resolution = docs.get(section);
        if (usable(resolution)) {
          if (resolution.docIds.has(docId)) return whole;
          return `[${parts[1]}](/regulation/${resolution.docId})`;
        }
        // Confirmed missing: an in-app link cannot open this statute.
        if (!resolution) return parts[1].replace(/\\([[\]])/g, "$1");
        return whole;
      }

      if (g.ref) return linkReference(g.ref, docs, linkedOn(offset + at));
      return whole;
    })
  );
}

/** One stretch of a reference: plain text, or the span a section's link covers. */
export interface MclPiece {
  start: number;
  end: number;
  /** Set on a piece that is a section's link; absent on plain text. */
  section?: string;
  resolution?: MclResolution | null;
}

/**
 * Cut one plain-text reference into plain pieces and one piece per section the
 * caller `wants`. The first piece of a reference carries the "MCL" prefix
 * ("MCL 333.2221"); later sections of a range or list cover just their own number,
 * or their own "MCL " / "§ " when the list repeats it ("MCL 1.2; MCL 3.4").
 */
function referencePieces(
  ref: string,
  wants: (section: string) => boolean
): MclPiece[] {
  const pieces: MclPiece[] = [];
  let last = 0;
  sectionTokens(ref).forEach((token, index) => {
    if (!wants(token.section)) return;
    const repeated = /(?:MCLs?\s+(?:§§?\s*|[Ss]ections?\s+)?|§§?\s*)$/.exec(
      ref.slice(last, token.start)
    );
    const from = index === 0 ? 0 : repeated ? token.start - repeated[0].length : token.start;
    if (from > last) pieces.push({ start: last, end: from });
    pieces.push({ start: from, end: token.end, section: token.section });
    last = token.end;
  });
  if (last < ref.length) pieces.push({ start: last, end: ref.length });
  return pieces;
}

/** Link each section inside one plain-text reference that the corpus holds. */
function linkReference(ref: string, docs: MclDocs, linked: Set<string>): string {
  const wants = (section: string) => {
    if (!usable(docs.get(section)) || linked.has(section)) return false;
    linked.add(section);
    return true;
  };
  return referencePieces(ref, wants)
    .map((piece) => {
      const text = ref.slice(piece.start, piece.end);
      if (!piece.section) return text;
      return `[${text}](/regulation/${(docs.get(piece.section) as MclResolution).docId})`;
    })
    .join("");
}

// ---------------------------------------------------------------------------
// Text that is not Markdown (the side reader, PIP-1381)
// ---------------------------------------------------------------------------

const MCL_REF_ANYWHERE = new RegExp(String.raw`\b${MCL_REF.source}`, "g");

/** Every distinct section the text names. The text is plain: no Markdown, no tags. */
export function mclSectionsInText(text: string): string[] {
  if (!text || !/MCL/.test(text)) return [];
  const sections = new Set<string>();
  for (const match of text.matchAll(MCL_REF_ANYWHERE)) {
    for (const token of sectionTokens(match[0])) sections.add(token.section);
  }
  return [...sections];
}

export interface MclSplitOptions {
  /** Sections that must stay text, e.g. the section being read. */
  skipSections?: ReadonlySet<string>;
  /** Record ids that must stay text: a section whose record is one of these. */
  skipDocIds?: ReadonlySet<string>;
}

/**
 * Cut plain text into pieces that cover all of it, in order. A piece with a
 * `section` is a reference to link: `resolution` is the record to open, or
 * `null` when the section is known not to be in the corpus. A section that was
 * not looked up (or failed to) stays plain text, as does the section being read.
 */
export function splitMclReferences(
  text: string,
  docs: MclDocs,
  options: MclSplitOptions = {}
): MclPiece[] {
  if (!text || !/MCL/.test(text)) return text ? [{ start: 0, end: text.length }] : [];
  const { skipSections, skipDocIds } = options;
  const wants = (section: string) => {
    if (!docs.has(section) || skipSections?.has(section)) return false;
    const resolution = docs.get(section);
    if (!resolution) return true;
    if (!usable(resolution)) return false;
    return !(skipDocIds && [...resolution.docIds].some((id) => skipDocIds.has(id)));
  };
  const pieces: MclPiece[] = [];
  let last = 0;
  const push = (piece: MclPiece) => {
    if (piece.end > piece.start) pieces.push(piece);
  };
  for (const match of text.matchAll(MCL_REF_ANYWHERE)) {
    const at = match.index ?? 0;
    push({ start: last, end: at });
    for (const piece of referencePieces(match[0], wants)) {
      push({
        start: at + piece.start,
        end: at + piece.end,
        ...(piece.section
          ? { section: piece.section, resolution: docs.get(piece.section) ?? null }
          : {}),
      });
    }
    last = at + match[0].length;
  }
  push({ start: last, end: text.length });
  return pieces;
}
