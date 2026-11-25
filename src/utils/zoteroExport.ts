/**
 * PIP-1102: a project's saved links as CSL JSON, the file Zotero imports with
 * File > Import. Each link is a Zotero Web Page. What the project does not
 * hold is left out, never guessed: only a link whose page was captured has an
 * author, a published date and a description.
 *
 * Tested with node:test, so this file imports no app code.
 */

import { authorNames } from "./authors.ts";
import { htmlToText } from "./htmlText.ts";

/** What the capture of a link's page recorded (`url_archives`), each null when it has none. */
export interface ExportArchive {
  title: string | null;
  author: string | null;
  publishedDate: string | null;
  description: string | null;
}

/** A saved link (`project_links`) and its capture, if it has one. */
export interface ExportLink {
  id: string;
  url: string;
  title: string;
  /** When the link was saved, as the database writes it. */
  addedAt: string;
  archive: ExportArchive | null;
}

interface CslDate {
  "date-parts": [number[]];
}

interface CslItem {
  id: string;
  type: "webpage";
  title: string;
  URL: string;
  author?: Array<{ literal: string }>;
  issued?: CslDate;
  accessed?: CslDate;
  "container-title"?: string;
  abstract?: string;
}

const DATE_ONLY = /^(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?$/;
// A full date with a time and an optional zone: the date as written is used, not shifted to local time.
const DATE_TIME =
  /^(\d{4})-(\d{2})-(\d{2})[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}(?::?\d{2})?)?$/;

/**
 * A date Zotero can read, only when its format is clear: "2026-11-24",
 * "2026-11", "2026", or a date with a time. Anything else ("01/07/2015" may
 * be January 7 or 1 July) gives null, so the item has no date, not a wrong one.
 */
export function cslDate(value: string | null | undefined): CslDate | null {
  const text = value?.trim();
  if (!text) return null;
  const match = DATE_TIME.exec(text) ?? DATE_ONLY.exec(text);
  if (!match) return null;
  const parts = match.slice(1, 4).filter((part) => part !== undefined).map(Number);
  const [year, month, day] = parts;
  if (month !== undefined && (month < 1 || month > 12)) return null;
  if (day !== undefined && (day < 1 || day > new Date(Date.UTC(year, month, 0)).getUTCDate())) {
    return null;
  }
  return { "date-parts": [parts] };
}

/** The site a link is on: its host without "www.", or null when the address has none. */
export function siteName(url: string): string | null {
  try {
    return new URL(url.trim()).hostname.replace(/^www\./i, "") || null;
  } catch {
    return null;
  }
}

/** One saved link as a CSL JSON Web Page. */
export function cslItem(link: ExportLink): CslItem {
  const archive = link.archive;
  const item: CslItem = {
    id: link.id,
    type: "webpage",
    title: link.title.trim() || archive?.title?.trim() || link.url,
    URL: link.url,
  };
  // The captured byline: each name as written, in one field, because "Last, First"
  // and "First Last, First Last" cannot be told apart.
  const authors = authorNames(archive?.author);
  if (authors.length > 0) item.author = authors.map((literal) => ({ literal }));
  const issued = cslDate(archive?.publishedDate);
  if (issued) item.issued = issued;
  // The day the link was saved.
  const accessed = cslDate(link.addedAt);
  if (accessed) item.accessed = accessed;
  const site = siteName(link.url);
  if (site) item["container-title"] = site;
  const abstract = archive?.description ? htmlToText(archive.description).trim() : "";
  if (abstract) item.abstract = abstract;
  return item;
}

/** The file's text: every link, in the order given. */
export function buildCslJson(links: readonly ExportLink[]): string {
  return `${JSON.stringify(links.map(cslItem), null, 2)}\n`;
}

/** "school-choice-research-zotero.json", from the project's title. */
export function zoteroFileName(projectTitle: string): string {
  const slug = projectTitle
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+/, "")
    .slice(0, 60)
    .replace(/-+$/, "");
  return `${slug || "project"}-zotero.json`;
}
