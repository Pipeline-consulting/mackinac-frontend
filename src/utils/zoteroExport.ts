/**
 * PIP-1102: a project's saved links as CSL JSON, the file Zotero imports with
 * File > Import. Each link is a Zotero Web Page. A value the project does not
 * hold, or that cannot be read for certain, is left out.
 *
 * Tested with node:test, so this file imports only plain helpers.
 */

import { authorNames, isRealAuthor } from "./authors.ts";
import { isSaveableLink } from "./savedLinks.ts";

/**
 * What the capture of a link's page recorded (`url_archives`). Its description
 * is not read: it is the first 200 characters of the page, menus included.
 */
export interface ExportArchive {
  title: string | null;
  author: string | null;
  publishedDate: string | null;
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
}

const DATE_ONLY = /^(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?$/;
// A full date with a time and an optional zone: a publication date is a day,
// so it is used as written, not shifted to local time.
const DATE_TIME =
  /^(\d{4})-(\d{2})-(\d{2})[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}(?::?\d{2})?)?$/;
/** "05/20/2015 12:00:00", as michigan.gov writes month/day/year. */
const MICHIGAN_GOV_DATE = /^(\d{1,2})\/(\d{1,2})\/(\d{4})(?: \d{1,2}:\d{2}(?::\d{2})?)?$/;
const MICHIGAN_GOV_HOST = /(^|\.)michigan\.gov$/i;
/** Years before this are a site's empty date ("0001-01-01"), not a page's. */
const FIRST_YEAR = 1000;

function datePartsOrNull(parts: number[]): CslDate | null {
  const [year, month, day] = parts;
  if (year < FIRST_YEAR) return null;
  if (month !== undefined && (month < 1 || month > 12)) return null;
  if (day !== undefined && (day < 1 || day > new Date(Date.UTC(year, month, 0)).getUTCDate())) {
    return null;
  }
  return { "date-parts": [parts] };
}

/**
 * A captured publication date, only when its format is clear: "2026-11-24",
 * "2026-11", "2026", a date with a time, or michigan.gov's month/day/year.
 * On another site "01/07/2015" may be January 7 or 1 July, so it is no date.
 */
export function publishedDate(value: string | null | undefined, host: string | null): CslDate | null {
  const text = value?.trim();
  if (!text) return null;
  const match = DATE_TIME.exec(text) ?? DATE_ONLY.exec(text);
  if (match) return datePartsOrNull(match.slice(1, 4).filter((part) => part !== undefined).map(Number));
  const us = host && MICHIGAN_GOV_HOST.test(host) ? MICHIGAN_GOV_DATE.exec(text) : null;
  return us ? datePartsOrNull([Number(us[3]), Number(us[1]), Number(us[2])]) : null;
}

/** The user's local day of a moment, as the rest of the app shows it. */
export function localDay(value: string): CslDate | null {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return { "date-parts": [[date.getFullYear(), date.getMonth() + 1, date.getDate()]] };
}

const BARE_ADDRESS = /^(?:[a-z0-9-]+\.)+[a-z]{2,}(?::\d+)?(?:[/?#]\S*)?$/i;
/** A file's name ("report.pdf"), which has the shape of a bare address. */
const FILE_NAME =
  /^[^/?#:]+\.(?:pdf|docx?|xlsx?|pptx?|csv|tsv|txt|rtf|od[tsp]|epub|html?|xml|json|js|jpe?g|png|gif|svg|webp|heic|mov|wav|zip|rar|tar|gz)(?:[/?#:]|$)/i;

/**
 * A saved link's full web address, with "https://" added to one saved without
 * it ("www.example.com/page"). Null for text that is not an address, such as
 * a file's name, which Add URL accepts.
 */
export function webAddress(value: string): string | null {
  const text = value.trim();
  if (/\s/.test(text)) return null;
  if (isSaveableLink(text)) return text;
  if (!BARE_ADDRESS.test(text) || FILE_NAME.test(text)) return null;
  // The pattern lets through some text the browser rejects ("example.com:99999").
  return isSaveableLink(`https://${text}`) ? `https://${text}` : null;
}

/** Titles a capture records when it could not read the page's own. */
const PLACEHOLDER_TITLES = new Set(["untitled", "just a moment...", "just a moment…", "pdf archive"]);

/** A title worth printing: not blank, the address itself, or a capture's placeholder. */
function realTitle(value: string | null | undefined, url: string): string | null {
  const title = value?.trim();
  if (!title || title === url.trim()) return null;
  if (!/\s/.test(title) && isSaveableLink(title)) return null;
  return PLACEHOLDER_TITLES.has(title.toLowerCase()) ? null : title;
}

/**
 * The names in a captured byline, which is the page's text: "By Jane Doe |
 * jdoe@example.com" is "Jane Doe". Each name stays as written, in one field,
 * because "Last, First" and "First Last, First Last" cannot be told apart.
 */
export function bylineNames(value: string | null | undefined): string[] {
  return authorNames(value)
    .map((name) =>
      name
        .split("|")[0]
        .replace(/\S+@\S+\.\S+/g, "")
        .trim()
        .replace(/^by(?::?\s+|:?$)/i, "")
        // The separator an email left behind: "Jane Doe, jdoe@x.com" is "Jane Doe".
        .replace(/^[\s,;:/–—-]+|[\s,;:/–—-]+$/g, "")
    )
    .filter((name) => isRealAuthor(name) && !/^(?:https?:\/\/|www\.)/i.test(name));
}

/** One saved link as a CSL JSON Web Page, or null when it has no web address. */
export function cslItem(link: ExportLink): CslItem | null {
  const url = webAddress(link.url);
  if (!url) return null;
  const host = new URL(url).hostname;
  const archive = link.archive;
  const item: CslItem = {
    id: link.id,
    type: "webpage",
    // A link saved without a title has its address as one.
    title: realTitle(link.title, link.url) ?? realTitle(archive?.title, link.url) ?? url,
    URL: url,
    "container-title": host.replace(/^www\./i, ""),
  };
  const authors = bylineNames(archive?.author);
  if (authors.length > 0) item.author = authors.map((literal) => ({ literal }));
  const issued = publishedDate(archive?.publishedDate, host);
  if (issued) item.issued = issued;
  // The day the link was saved.
  const accessed = localDay(link.addedAt);
  if (accessed) item.accessed = accessed;
  return item;
}

/** The links oldest first by the day saved; one with an unreadable date goes last; ties keep id order. */
export function oldestFirst<T extends Pick<ExportLink, "id" | "addedAt">>(links: readonly T[]): T[] {
  const time = (link: T) => {
    const parsed = Date.parse(link.addedAt);
    return Number.isNaN(parsed) ? Number.POSITIVE_INFINITY : parsed;
  };
  return [...links].sort((a, b) => time(a) - time(b) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

/** The file's items, in the order given, and how many links had no web address. */
export function cslItems(links: readonly ExportLink[]): { items: CslItem[]; skipped: number } {
  const items = links.map(cslItem).filter((item): item is CslItem => item !== null);
  return { items, skipped: links.length - items.length };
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
