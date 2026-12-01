/**
 * PIP-1102: a project's saved links as CSL JSON, the file Zotero imports with
 * File > Import. Each link is a Zotero Web Page. A value the project does not
 * hold, or that cannot be read for certain, is left out.
 *
 * Tested with node:test, so this file imports only plain helpers.
 */

import { authorNames, isMissingValue, isRealAuthor } from "./authors.ts";
import { duplicateLinkKey, isSaveableLink } from "./savedLinks.ts";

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

/**
 * A library document linked to a project (`project_linked_documents`). The
 * row holds only what was known when it was linked; the record's own citation
 * details come from `DocumentCitation`.
 */
export interface ExportDocument {
  id: string;
  /** Null for a whole chapter or act, which is no one record. */
  docId: string | null;
  title: string;
  /** When the document was linked, as the database writes it. */
  addedAt: string;
  sectionNumber: string | null;
  ruleStart: string | null;
  ruleEnd: string | null;
}

/**
 * The library's details for each linked record, asked in batches of
 * `batchSize` ids (each id once; chapters and acts have none), one batch at a
 * time so a large project does not send them all to the API at once. A
 * record the library cannot find is absent from the map. A failed batch
 * rejects the lookup and no later batch is sent, so the export stops before a
 * file is made.
 */
export async function citationsInBatches(
  docIds: readonly (string | null)[],
  fetchBatch: (ids: string[]) => Promise<ReadonlyArray<DocumentCitation & { id: string }>>,
  batchSize: number
): Promise<Map<string, DocumentCitation>> {
  const ids = [...new Set(docIds.filter((id): id is string => !!id))];
  const found = new Map<string, DocumentCitation>();
  for (let start = 0; start < ids.length; start += batchSize) {
    for (const record of await fetchBatch(ids.slice(start, start + batchSize))) {
      found.set(record.id, record);
    }
  }
  return found;
}

/** What `POST /documents/metadata` returns for one record (PIP-1618). */
export interface DocumentCitation {
  source: string;
  title?: string | null;
  section_number?: string | null;
  url?: string | null;
  published_date?: string | null;
  authors?: string[] | null;
  rule_start?: string | null;
  rule_end?: string | null;
}

interface CslDate {
  "date-parts": [number[]];
}

type CslAuthor = { literal: string } | { family: string; given: string };

export interface CslItem {
  id: string;
  type: "webpage" | "legislation" | "document";
  title: string;
  URL?: string;
  author?: CslAuthor[];
  issued?: CslDate;
  accessed?: CslDate;
  "container-title"?: string;
  section?: string;
}

const MCL_SOURCE = "Michigan Compiled Laws";
const MAC_SOURCE = "Michigan Administrative Code";
const ARTICLES_SOURCE = "Mackinac Website Publications/Articles";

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

/** Real text, or undefined for a blank or a missing-value word ("nan": 62 article titles on staging). */
const text = (value: string | null | undefined) => (value && !isMissingValue(value) ? value.trim() : undefined);

/** The title of a record with none, which a real title on another copy replaces. */
const UNTITLED = "Untitled";

/**
 * The names of an article's authors as the library stores them, one per entry
 * ("Van Beek, Michael"): last name, then first. On staging 17,764 of 17,817
 * names have that one comma, including 801 with a space in the last name, so
 * a space does not mean "First Last". Each is cleaned as the reader cleans a
 * byline (`authorNames`: "Skorup, nan" is "Skorup", entities decoded), with
 * runs of spaces closed ("Glaser , Peter  S."). Any other shape stays whole.
 */
function articleAuthors(names: readonly string[] | null | undefined): CslAuthor[] {
  return authorNames(names ?? []).map((raw) => {
    const name = raw.replace(/\s+/g, " ").trim();
    const [family, given, ...rest] = name.split(",").map((part) => part.trim());
    return family && given && rest.length === 0 ? { family, given } : { literal: name };
  });
}

/** "R 285.537.1-R 285.537.4", the way the Library lists a rule's range. */
function ruleRange(start: string | undefined, end: string | undefined): string | undefined {
  if (!start) return end;
  return end && end !== start ? `${start}-${end}` : start;
}

/**
 * One linked library document as a CSL item, from the record `citation`
 * describes (undefined when the project holds a whole chapter or act, or the
 * record can no longer be found). The record's own source decides the type,
 * not the row's `source_type`, which is "mcl" for an article saved from the
 * reader. A law or rule is a Zotero Statute, an article a Web Page, any other
 * record a Document; a record that cannot be found is a Document with its
 * saved title, and a chapter or act a Statute with its saved title.
 */
export function documentItem(doc: ExportDocument, citation: DocumentCitation | undefined): CslItem {
  const item: CslItem = {
    id: doc.id,
    type: doc.docId === null ? "legislation" : "document",
    title: text(citation?.title) ?? text(doc.title) ?? UNTITLED,
  };
  // A whole chapter or act is always one of the Compiled Laws.
  if (doc.docId === null) item["container-title"] = MCL_SOURCE;
  // A rule has no address of its own, and none is made up.
  const address = citation?.url ? webAddress(citation.url) : null;
  if (address) item.URL = address;

  if (citation?.source === MCL_SOURCE || citation?.source === MAC_SOURCE) {
    item.type = "legislation";
    item["container-title"] = citation.source;
    const section =
      citation.source === MCL_SOURCE
        ? (text(citation.section_number) ?? text(doc.sectionNumber))
        : ruleRange(text(citation.rule_start) ?? text(doc.ruleStart), text(citation.rule_end) ?? text(doc.ruleEnd));
    if (section) item.section = section;
  } else if (citation?.source === ARTICLES_SOURCE) {
    item.type = "webpage";
    const host = address ? new URL(address).hostname : null;
    if (host) item["container-title"] = host.replace(/^www\./i, "");
    const authors = articleAuthors(citation.authors);
    if (authors.length > 0) item.author = authors;
    const issued = publishedDate(citation.published_date, host);
    if (issued) item.issued = issued;
  }
  const accessed = localDay(doc.addedAt);
  if (accessed) item.accessed = accessed;
  return item;
}

interface Entry {
  id: string;
  item: CslItem;
  addedAt: string;
  library: boolean;
  docId: string | null;
}

/** Copies of one source, each group oldest first. */
type Group = Entry[];

/**
 * Sorts the entries into copies of one source. Two saved links are the same
 * when they address the same page. Two library documents are the same only
 * when they are the same record: different records can share an address (on
 * staging, 127 pairs of MCL sections, such as 380.1341 and 380.1341a, which
 * are both repealed), and merging them would drop a section. A saved link
 * joins the library document whose page it addresses, the oldest such one.
 */
function groupCopies(entries: readonly Entry[]): Group[] {
  const libraryGroups: Group[] = [];
  const byRecord = new Map<string, Group>();
  const linkGroups = new Map<string, Group>();
  for (const entry of oldestFirst(entries)) {
    if (entry.library) {
      const group = entry.docId ? byRecord.get(entry.docId) : undefined;
      if (group) {
        group.push(entry);
      } else {
        const next = [entry];
        libraryGroups.push(next);
        if (entry.docId) byRecord.set(entry.docId, next);
      }
    } else {
      const key = duplicateLinkKey(entry.item.URL ?? "");
      const group = linkGroups.get(key);
      if (group) group.push(entry);
      else linkGroups.set(key, [entry]);
    }
  }

  // Each page's oldest library record, keyed once rather than per link.
  const recordByAddress = new Map<string, Group>();
  for (const group of libraryGroups) {
    const url = group[0].item.URL;
    if (url === undefined) continue;
    const key = duplicateLinkKey(url);
    if (!recordByAddress.has(key)) recordByAddress.set(key, group);
  }
  const groups: Group[] = [...libraryGroups];
  for (const [key, linkGroup] of linkGroups) {
    const record = recordByAddress.get(key);
    if (record) record.push(...linkGroup);
    else groups.push(linkGroup);
  }
  // Oldest copy first within a group, and the groups by their oldest copy.
  const ordered = groups.map((group) => oldestFirst(group));
  return oldestFirst(ordered.map((group) => ({ id: group[0].id, addedAt: group[0].addedAt, group }))).map(
    (head) => head.group
  );
}

/**
 * Copies of one source as a single item. A library document is the base when
 * there is one, else the oldest copy. The title comes from the first copy
 * with a real one (not a link's bare address or the "Untitled" stand-in), and
 * the access date from the oldest copy. A Web Page also takes its author and
 * date from the first copy that has each; a law, rule or other library record
 * keeps its own, so a saved legislature page's byline or date never lands on
 * a statute. `group` is oldest first.
 */
function combine(group: readonly Entry[]): CslItem {
  const base = group.find((entry) => entry.library) ?? group[0];
  const copies = [base, ...group.filter((entry) => entry !== base)].map((entry) => entry.item);
  const merged: CslItem = { ...base.item };
  const title = copies.find((copy) => copy.title !== copy.URL && copy.title !== UNTITLED);
  if (title) merged.title = title.title;
  if (merged.type === "webpage") {
    const author = copies.find((copy) => copy.author)?.author;
    if (author) merged.author = author;
    const issued = copies.find((copy) => copy.issued)?.issued;
    if (issued) merged.issued = issued;
  }
  const accessed = group.map((entry) => entry.item.accessed).find((day) => day !== undefined);
  if (accessed) merged.accessed = accessed;
  return merged;
}

/**
 * The file's items: a project's saved links and linked library documents,
 * oldest first, with copies of one source combined. Returns how many links
 * had no web address (left out) and how many copies were folded into another.
 * `citations` is keyed by library record id.
 */
export function exportItems(
  links: readonly ExportLink[],
  documents: readonly ExportDocument[],
  citations: ReadonlyMap<string, DocumentCitation>
): { items: CslItem[]; skipped: number; combined: number } {
  const entries: Entry[] = [];
  let skipped = 0;
  for (const link of links) {
    const item = cslItem(link);
    if (item) entries.push({ id: link.id, item, addedAt: link.addedAt, library: false, docId: null });
    else skipped += 1;
  }
  for (const doc of documents) {
    const citation = doc.docId ? citations.get(doc.docId) : undefined;
    entries.push({ id: doc.id, item: documentItem(doc, citation), addedAt: doc.addedAt, library: true, docId: doc.docId });
  }

  const groups = groupCopies(entries);
  const items = groups.map((group) => (group.length === 1 ? group[0].item : combine(group)));
  return { items, skipped, combined: entries.length - groups.length };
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
