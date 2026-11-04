/**
 * MCL cross-references in the side reader (PIP-1381).
 *
 * A statute reads "...MCL 18.1364 and 18.1364a..." and the reader used to show it
 * as plain text. This links each such reference to the section's record so a
 * click opens it in a tab beside the current one, and marks a section the library
 * does not hold, so the click is not a dead end. Only explicit "MCL <section>"
 * citations are linked, so a plain number never is.
 *
 * Pure text in, text out; which record holds a section comes from the caller
 * (see `useMclSectionDocs`). The tags of an HTML document are never touched, and
 * neither is text inside a link, so the visible text stays exactly as it was and
 * the in-document search counts the same words.
 */
import {
  mclSectionsInText,
  normalizeMclSection,
  splitMclReferences,
  type MclDocs,
  type MclPiece,
} from "./mclReferences.ts";
import { htmlParts } from "./htmlParts.ts";

export interface MclReaderContext {
  /** The section being read; its own citation is not linked. */
  sectionNumber?: string;
  /** The record being read. */
  docId?: string;
}

/** Shown on a section the library does not hold. */
export const MCL_NOT_IN_LIBRARY = "Not in library";

/**
 * Link styling, Tailwind only (AGENTS.md). Exported so the plain-text renderer
 * uses the same classes inside JSX as an HTML document gets inside its string.
 */
export const MCL_XREF_LINK_CLASS =
  "mcl-xref underline underline-offset-2 cursor-pointer text-primary hover:decoration-2";
export const MCL_XREF_MISSING_CLASS =
  "mcl-xref mcl-xref-missing underline underline-offset-2 cursor-not-allowed text-inherit " +
  "decoration-dotted decoration-muted-foreground";

const NBSP_ENTITY = /&(?:nbsp|#160|#xa0);/gi;
const SECTION_SIGN_ENTITY = /&(?:sect|#167|#xa7);/gi;
const DASH_ENTITY = /&(?:ndash|mdash|#8211|#8212|#x2013|#x2014);/gi;
const AMPERSAND_ENTITY = /&amp;/gi;

/**
 * The text as the reference matcher should see it, the same length as the
 * original so positions carry over: "MCL&nbsp;18.1364" reads "MCL      18.1364".
 * A range written with an entity ("18.1364&ndash;18.1365", "18.1364&amp;18.1365")
 * reads with the character it stands for, so its later sections link too. Used
 * for HTML and plain text alike, so both read a reference the same way.
 */
function matchableText(html: string): string {
  return html
    .replace(NBSP_ENTITY, (entity) => " ".repeat(entity.length))
    .replace(SECTION_SIGN_ENTITY, (entity) => "§" + " ".repeat(entity.length - 1))
    .replace(DASH_ENTITY, (entity) => "–" + " ".repeat(entity.length - 1))
    .replace(AMPERSAND_ENTITY, (entity) => "&" + " ".repeat(entity.length - 1));
}

const SKIPPED_TAGS = new Set(["a", "script", "style", "textarea"]);

/** Text nodes of an HTML string, outside links and scripts, with their position. */
function* textNodes(html: string): Generator<{ text: string; start: number; end: number }> {
  let skipped = 0;
  for (const part of htmlParts(html)) {
    if (part.kind === "comment") continue;
    if (part.kind === "tag") {
      const tag = part.tag;
      if (tag && SKIPPED_TAGS.has(tag.name) && !tag.selfClosing) {
        skipped = Math.max(0, skipped + (tag.closing ? -1 : 1));
      }
      continue;
    }
    if (skipped === 0) yield { text: part.value, start: part.start, end: part.end };
  }
}

/** The sections an HTML document cites, in order. */
export function mclSectionsInHtml(html: string): string[] {
  if (!html || !/MCL/.test(html)) return [];
  const sections = new Set<string>();
  for (const node of textNodes(html)) {
    for (const section of mclSectionsInText(matchableText(node.text))) sections.add(section);
  }
  return [...sections];
}

function skipsOf(context: MclReaderContext) {
  return {
    skipSections: context.sectionNumber
      ? new Set([normalizeMclSection(context.sectionNumber)])
      : undefined,
    skipDocIds: context.docId ? new Set([context.docId]) : undefined,
  };
}

function escapeAttribute(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
}

/** The link (or the "not in library" mark) for one piece, around its original markup. */
function anchorFor(piece: MclPiece, markup: string): string {
  const section = escapeAttribute(piece.section ?? "");
  if (!piece.resolution) {
    return (
      `<span class="${MCL_XREF_MISSING_CLASS}" data-mcl-section="${section}" ` +
      `title="${MCL_NOT_IN_LIBRARY}" aria-disabled="true">${markup}</span>`
    );
  }
  const docId = escapeAttribute(piece.resolution.docId);
  return (
    `<a class="${MCL_XREF_LINK_CLASS}" href="/regulation/${docId}" data-mcl-doc="${docId}" ` +
    `data-mcl-section="${section}" target="_blank" rel="noopener noreferrer">${markup}</a>`
  );
}

/**
 * Link the MCL references in an HTML document. The result differs from the input
 * only by the anchors added around references; everything else is byte for byte.
 */
export function linkMclReferencesInHtml(
  html: string,
  docs: MclDocs,
  context: MclReaderContext = {}
): string {
  if (!html || !/MCL/.test(html) || docs.size === 0) return html;
  const options = skipsOf(context);
  let out = "";
  let last = 0;
  for (const node of textNodes(html)) {
    const pieces = splitMclReferences(matchableText(node.text), docs, options);
    if (!pieces.some((piece) => piece.section)) continue;
    out += html.slice(last, node.start);
    for (const piece of pieces) {
      const markup = node.text.slice(piece.start, piece.end);
      out += piece.section ? anchorFor(piece, markup) : markup;
    }
    last = node.end;
  }
  return out + html.slice(last);
}

/** The sections a plain-text document cites, in order. */
export function mclSectionsInPlainText(text: string): string[] {
  if (!text || !/MCL/.test(text)) return [];
  return mclSectionsInText(matchableText(text));
}

/** Cut plain text into the runs a reader renders, linking the references it can. */
export function splitMclReaderText(
  text: string,
  docs: MclDocs,
  context: MclReaderContext = {}
): Array<{ text: string; section?: string; docId?: string | null }> {
  // Matched on the entity-normalized copy; the runs keep the text as written.
  return splitMclReferences(matchableText(text), docs, skipsOf(context)).map((piece) => ({
    text: text.slice(piece.start, piece.end),
    ...(piece.section
      ? { section: piece.section, docId: piece.resolution ? piece.resolution.docId : null }
      : {}),
  }));
}
