/**
 * Stepping between Compiled Laws sections and opening their chapter (PIP-1562).
 *
 * Tested with node:test, so this file imports only types.
 */
import type { MclChapter, MclSectionRef } from "../lib/api.ts";

const MCL_SOURCE = "Michigan Compiled Laws";

interface FormattedLike {
  source?: string;
  metadata?: { section_number?: string; [field: string]: unknown } | null;
  raw_data?: { source?: string; section_number?: string; [field: string]: unknown } | null;
}

/**
 * The section number of a Compiled Laws section, or null for any other
 * document (a rule, an opinion, an article), which gets no section controls.
 */
export function mclNavigationSection(document: FormattedLike | null | undefined): string | null {
  if (!document) return null;
  // The top-level source is "Unknown" for some records; the raw record's counts too.
  if (document.source !== MCL_SOURCE && document.raw_data?.source !== MCL_SOURCE) return null;
  const section = String(document.metadata?.section_number || document.raw_data?.section_number || "").trim();
  return section || null;
}

/** The chapter that holds the Constitution: articles as "IV 4", the Schedule as bare numbers. */
export const CONSTITUTION_CHAPTER = "1";
const CONSTITUTION_ARTICLE = /^([IVXLC]+)\s+(\d+[a-z]*)$/;
const CONSTITUTION_SCHEDULE = /^\d+[a-z]*$/i;
// Probate Code numbers are stored with a word in front ("Section 712A.1").
const SECTION_WORD = /^section\s+/i;

/** The number as the chapter list shows it: "712A.1" for one stored as "Section 712A.1". */
export function mclSectionNumber(section: Pick<MclSectionRef, "section_number">): string {
  return section.section_number.trim().replace(SECTION_WORD, "");
}

/**
 * The label a section's tab and links use: "MCL 18.1364", "MCL 712A.1" for
 * a number stored as "Section 712A.1", and, in chapter 1 only,
 * "Const. art. IV, § 4" or "Const. Schedule § 10" for the Constitution, which
 * is no MCL section. Elsewhere every number reads as an MCL section.
 */
export function mclSectionLabel(section: Pick<MclSectionRef, "section_number">, chapter?: string): string {
  const number = mclSectionNumber(section);
  if (chapter === CONSTITUTION_CHAPTER) {
    const article = CONSTITUTION_ARTICLE.exec(number);
    if (article) return `Const. art. ${article[1]}, § ${article[2]}`;
    if (CONSTITUTION_SCHEDULE.test(number)) return `Const. Schedule § ${number}`;
  }
  return `MCL ${number}`;
}

/** "Chapter 18", or "Chapter 18 · Natural resources and environmental protection". */
export function mclChapterHeading(chapter: string, description?: string | null): string {
  return description ? `Chapter ${chapter} · ${sentenceCase(description)}` : `Chapter ${chapter}`;
}

/** The chapter names are stored in capitals ("PUBLIC HEALTH"). */
function sentenceCase(text: string): string {
  const lower = text.toLowerCase();
  return lower.charAt(0).toUpperCase() + lower.slice(1);
}

export interface MclChapterGroup {
  /** The Act ("Act 431 of 1984"), or null for sections without one. */
  act: string | null;
  description: string | null;
  sections: MclSectionRef[];
}

/**
 * A chapter's sections grouped by Act, in number order. An Act whose sections
 * are not consecutive appears once per run, so the list never reorders.
 * `filter` keeps the sections whose number or title contains it.
 */
export function mclChapterGroups(chapter: MclChapter, filter = ""): MclChapterGroup[] {
  const wanted = filter.trim().toLowerCase();
  const groups: MclChapterGroup[] = [];
  for (const section of chapter.sections) {
    if (
      wanted &&
      !section.section_number.toLowerCase().includes(wanted) &&
      !section.title.toLowerCase().includes(wanted)
    ) {
      continue;
    }
    const last = groups[groups.length - 1];
    if (last && last.act === section.act) {
      last.sections.push(section);
    } else {
      groups.push({
        act: section.act,
        description: (section.act && chapter.acts[section.act]) || null,
        sections: [section],
      });
    }
  }
  return groups;
}

/**
 * Whether a click on a section link should be handled in the app. The
 * browser's own gestures (a new tab or window) are kept.
 */
export function isPlainClick(event: {
  metaKey: boolean;
  ctrlKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
  button: number;
}): boolean {
  return !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey && event.button === 0;
}
