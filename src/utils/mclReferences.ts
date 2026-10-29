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

// `333.2221`, `388.1764l`. The first section after "MCL" may be short
// (`15.231`, `8.3a`); the ones after it (a range end, a list member) need at
// least three digits so "MCL 333.2221 - 5.25 percent" is not read as a range.
const SECTION = String.raw`\d{1,3}\.\d{1,5}[a-zA-Z]?(?![\w]|\.\d)`;
const SECTION_NEXT = String.raw`\d{1,3}\.\d{3,5}[a-zA-Z]?(?![\w]|\.\d)`;
// `333.2221–.2230`: a range end that drops the chapter, which it shares with
// the section before it.
const SECTION_SHORT = String.raw`\.\d{3,5}[a-zA-Z]?(?![\w]|\.\d)`;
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

function mapOutsideCode(text: string, fn: (segment: string) => string): string {
  let out = "";
  let last = 0;
  for (const match of text.matchAll(CODE_SPAN)) {
    const at = match.index ?? 0;
    out += fn(text.slice(last, at)) + match[0];
    last = at + match[0].length;
  }
  return out + fn(text.slice(last));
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
        const parts = LINK_PARTS.exec(g.link);
        const section = parts && !g.link.startsWith("!") ? citedSection(parts[1]) : null;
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
 * A label that is itself a citation: another MCL section, an AG opinion, an
 * administrative rule, or a case ("McCormick v. Carrier"). Descriptive text such
 * as "Income Tax Act § 30a" is not, since it can name the same statute.
 */
const OTHER_CITATION = /^\s*(?:mcls?\s|oag\s+\d|r\s+\d{1,3}\.\d)|\sv\.?\s/i;

interface LinkInfo {
  label: string;
  section: string | null;
  href: string;
}

/** Every link in the text with its MCL section (if its label names one). */
function collectLinks(segments: string[]): LinkInfo[] {
  const links: LinkInfo[] = [];
  for (const segment of segments) {
    for (const match of segment.matchAll(SKIP_OR_REF)) {
      const link = match.groups?.link;
      if (!link || link.startsWith("!")) continue;
      const parts = LINK_PARTS.exec(link);
      if (!parts) continue;
      links.push({ label: parts[1], section: citedSection(parts[1]), href: parts[2] });
    }
  }
  return links;
}

function codeFreeSegments(text: string): string[] {
  const segments: string[] = [];
  mapOutsideCode(text, (segment) => {
    segments.push(segment);
    return segment;
  });
  return segments;
}

/**
 * Link MCL references to their statute records.
 *
 * - Plain `MCL 333.2221` becomes a link when the section is in the corpus, and
 *   stays text when it is not (or has not been looked up).
 * - A link labelled `MCL <section>` that opens an app document which is not a
 *   record of that section is repointed to the right one. If the section is not
 *   in the corpus and the same URL is also given to a link with a different
 *   label (the agent reused another document's URL), the link is dropped to
 *   plain text rather than left pointing at the wrong document.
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

/** Linked text per lookup result; a new result (new map) starts a new cache. */
const linkedByDocs = new WeakMap<MclDocs, Map<string, string>>();
const MAX_CACHED_TEXTS = 500;

function link(text: string, docs: MclDocs): string {
  // Labels that share each destination, to spot a URL given to two different cites.
  const labelsByHref = new Map<string, Set<string>>();
  for (const link of collectLinks(codeFreeSegments(text))) {
    const key = internalDocId(link.href) ?? link.href;
    const label = link.section ? `mcl ${link.section}` : link.label.trim().toLowerCase();
    const labels = labelsByHref.get(key) ?? new Set<string>();
    labels.add(label);
    labelsByHref.set(key, labels);
  }

  return mapOutsideCode(text, (segment) =>
    segment.replace(SKIP_OR_REF, (whole, ...args) => {
      const g = args[args.length - 1] as Record<string, string | undefined>;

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
        // Not in the corpus (or an unusable id): only a URL the agent also gave
        // to a different citation is known to be wrong.
        const own = `mcl ${section}`;
        const sharedWithOther = [...(labelsByHref.get(docId) ?? [])].some(
          (label) => label !== own && OTHER_CITATION.test(label)
        );
        return sharedWithOther && !resolution ? parts[1].replace(/\\([[\]])/g, "$1") : whole;
      }

      if (g.ref) return linkReference(g.ref, docs);
      return whole;
    })
  );
}

/** Link each section inside one plain-text reference that the corpus holds. */
function linkReference(ref: string, docs: MclDocs): string {
  let out = "";
  let last = 0;
  sectionTokens(ref).forEach((token, index) => {
    const resolution = docs.get(token.section);
    if (!usable(resolution)) return;
    // The first link carries the "MCL" prefix ("[MCL 333.2221](…)"); later
    // sections of a range or list link just their own number, or their own
    // "MCL " / "§ " when the list repeats it ("MCL 1.2; MCL 3.4").
    const repeated = /(?:MCLs?\s+(?:§§?\s*|[Ss]ections?\s+)?|§§?\s*)$/.exec(
      ref.slice(last, token.start)
    );
    const from = index === 0 ? 0 : repeated ? token.start - repeated[0].length : token.start;
    out += ref.slice(last, from) + `[${ref.slice(from, token.end)}](/regulation/${resolution.docId})`;
    last = token.end;
  });
  return out + ref.slice(last);
}
