/**
 * Display helpers for Michigan Attorney General opinions served by
 * `GET /documents/{id}` (Mongo `mackinac_research_docs`). The backend returns
 * an empty top-level `content`; the opinion text, label and citation lists
 * live in `raw_data`. Ingestion fields (`raw_data`, `unresolved_citations`,
 * `opinion_suffix`, hashes, run ids) are never shown.
 */
import { AG_OPINIONS_SOURCE, isHistoricalAgRecord } from "@/constants/agOpinions";
import { escapeMarkdown } from "@/utils/markdownEscape";
import { httpUrlOrUndefined } from "@/utils/urlUtils";

export const AG_OPINION_DOCUMENT_TYPE = "ag_opinion";

type AgOpinionLike = {
  source?: string;
  document_type?: string;
  title?: string;
  opinion_label?: string;
  year?: number | string;
  source_url?: string;
  is_historical?: boolean;
  record_type?: string;
  pdf_pages?: string;
  volume_file?: string;
  date_precision?: string;
  report_year_last?: number | string;
  mcl_citation_links?: Array<{ section?: unknown }> | null;
  cited_mcl_sections?: unknown[] | null;
};

export function isHistoricalAgDocument(
  doc: { is_historical?: boolean | string; document_type?: string } | null | undefined
): boolean {
  return isHistoricalAgRecord(doc);
}

export function historicalAgKindLabel(
  doc: { record_type?: string; document_type?: string } | null | undefined
): string {
  const kind = doc?.record_type || (doc?.document_type === "ag_historical_report" ? "report" : "opinion");
  if (kind === "report") return "Historical annual report";
  if (kind === "appendix") return "Historical report appendix";
  return "Historical Attorney General letter";
}

export function isAgOpinionDocument(
  doc: { source?: string; document_type?: string } | null | undefined
): boolean {
  if (!doc) return false;
  if ((doc.document_type || "") === AG_OPINION_DOCUMENT_TYPE) return true;
  return (doc.source || "").trim() === AG_OPINIONS_SOURCE;
}

/** Roughly one screen-friendly paragraph; the stored text has no line breaks at all. */
const MIN_PARAGRAPH_CHARS = 600;

/** A period after one of these ends a citation or title, not a sentence. */
const NON_SENTENCE_END =
  /(?:^|[\s("])(?:mich|app|no|nos|op|ops|atty|gen|const|sec|secs|stat|ann|comp|laws|v|vs|re|inc|co|corp|ltd|dept|dr|mr|mrs|ms|jr|sr|st|ch|art|subd|par|cf|supp|cir|ed|vol|pp|rev|reg|admin|mcl|msa|mcla|cl|u\.s|p\.a|n\.w|n\.e|s\.w|s\.e|[a-z])$/i;

/** "1." or "2." in front of a numbered question is a list marker, not a sentence end. */
const LIST_MARKER = /(?:^|[\s"(])\d{1,2}$/;

/** A sentence end followed by the start of the next sentence. */
const SENTENCE_BOUNDARY = /([.?!]["')\]]*)\s+(?=["(]?[A-Z])/g;

/**
 * Flat opinion text -> Markdown paragraphs. Text is never dropped or reordered:
 * only whitespace is normalised, paragraph breaks are added at sentence ends
 * (not inside citations such as "Mich App"), and Markdown characters are escaped.
 */
export function formatAgOpinionText(raw?: string | null): string {
  const text = String(raw || "").replace(/\s+/g, " ").trim();
  if (!text) return "";

  const paragraphs: string[] = [];
  let start = 0;
  for (const match of text.matchAll(SENTENCE_BOUNDARY)) {
    const at = match.index ?? 0; // first character of the sentence-ending mark
    const end = at + match[1].length;
    if (end - start < MIN_PARAGRAPH_CHARS) continue;
    const lastWord = text.slice(Math.max(start, at - 12), at);
    if (
      match[1].startsWith(".") &&
      (text[at - 1] === "." || NON_SENTENCE_END.test(lastWord) || LIST_MARKER.test(lastWord))
    ) {
      continue; // an ellipsis, a citation abbreviation, or a list number
    }
    paragraphs.push(text.slice(start, end));
    start = at + match[0].length;
  }
  paragraphs.push(text.slice(start));

  return paragraphs
    .map((paragraph) => paragraph.trim())
    .filter(Boolean)
    .map(escapeMarkdown)
    .join("\n\n");
}

/** Some records store the first lines of the opinion body as their title. */
const MAX_HEADING_CHARS = 160;

export function shortAgOpinionHeading(title: string): string {
  if (title.length <= MAX_HEADING_CHARS) return title;
  const cut = title.lastIndexOf(" ", MAX_HEADING_CHARS);
  return `${title.slice(0, cut > 0 ? cut : MAX_HEADING_CHARS).trimEnd()}…`;
}

/**
 * Distinct MCL sections an opinion cites, in citation order. The stored link
 * list repeats a section once per mention ("MCL 206.51", "MCL 206.51(1)").
 */
export function agOpinionMclSections(doc: AgOpinionLike | null | undefined): string[] {
  if (!doc) return [];
  const fromLinks = (doc.mcl_citation_links ?? []).map((link) => link?.section);
  const candidates = fromLinks.length ? fromLinks : doc.cited_mcl_sections ?? [];
  const seen = new Set<string>();
  for (const candidate of candidates) {
    const section =
      typeof candidate === "string"
        ? candidate.replace(/^\s*(?:MCL|Sec(?:tion|\.)?|§)\s*/i, "").trim()
        : "";
    if (section) seen.add(section);
  }
  return [...seen];
}

export function historicalAgFormatterFields(doc: AgOpinionLike | null | undefined): {
  historical: boolean;
  recordType?: string;
  pdfPages?: string;
  volumeFile?: string;
  datePrecision?: string;
  bookYear?: number | string;
} {
  return {
    historical: isHistoricalAgDocument(doc),
    recordType: doc?.record_type,
    pdfPages: doc?.pdf_pages,
    volumeFile: doc?.volume_file,
    datePrecision: doc?.date_precision,
    bookYear: doc?.report_year_last ?? doc?.year,
  };
}

export function agOpinionViewerChrome(doc: AgOpinionLike | null | undefined): {
  title: string;
  division: string;
  sourceUrl?: string;
  analysisDate?: string;
} | null {
  if (!isAgOpinionDocument(doc) || !doc) return null;
  return {
    // The page header, Save dialog and chat prompt use this title too.
    title: shortAgOpinionHeading(doc.title || doc.opinion_label || "Attorney General opinion"),
    division: [
      isHistoricalAgDocument(doc) ? historicalAgKindLabel(doc) : "Attorney General opinion",
      // An undated book stores the volume year on the letter. The page body
      // already says "Year of the book", so the subtitle leaves that year off.
      isHistoricalAgDocument(doc) && doc.date_precision !== "exact"
        ? ""
        : doc.year
          ? String(doc.year)
          : "",
    ]
      .filter(Boolean)
      .join(" · "),
    // Most records carry an internal "preservica:" path, which is not a link.
    sourceUrl: httpUrlOrUndefined(doc.source_url),
  };
}
