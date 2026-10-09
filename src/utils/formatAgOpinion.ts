/**
 * Display helpers for Michigan Attorney General opinions served by
 * `GET /documents/{id}` (Mongo `mackinac_research_docs`). The backend returns
 * an empty top-level `content`; the opinion text, label and citation lists
 * live in `raw_data`. Ingestion fields (`raw_data`, `unresolved_citations`,
 * `opinion_suffix`, hashes, run ids) are never shown.
 */
import { AG_OPINIONS_SOURCE } from "@/constants/agOpinions";
import { httpUrlOrUndefined } from "@/utils/urlUtils";

export const AG_OPINION_DOCUMENT_TYPE = "ag_opinion";

type AgOpinionLike = {
  source?: string;
  document_type?: string;
  title?: string;
  opinion_label?: string;
  year?: number | string;
  source_url?: string;
  mcl_citation_links?: Array<{ section?: unknown }> | null;
  cited_mcl_sections?: unknown[] | null;
};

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

/** Characters ReactMarkdown would otherwise read as formatting. */
const MARKDOWN_SPECIALS = /([\\`*_[\]<>~|])/g;

function escapeMarkdown(paragraph: string): string {
  return paragraph
    .replace(MARKDOWN_SPECIALS, "\\$1")
    .replace(/^(\d+)([.)])(\s)/, "$1\\$2$3")
    .replace(/^([-+#])/, "\\$1");
}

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
    division: ["Attorney General opinion", doc.year ? String(doc.year) : ""]
      .filter(Boolean)
      .join(" · "),
    // Most records carry an internal "preservica:" path, which is not a link.
    sourceUrl: httpUrlOrUndefined(doc.source_url),
  };
}
