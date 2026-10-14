/**
 * Display helpers for House / Senate Fiscal Agency analyses.
 *
 * Mongo stores PyMuPDF extracts as one run-on string: page stamps
 * (`Page 2 of 4`, `sb8/2526`, House phone/URL letterhead) sit in the
 * middle of sentences, and the real memo structure is ALL-CAPS section
 * words (RATIONALE, CONTENT, SUMMARY:, FISCAL IMPACT). This module
 * turns that extract into markdown a researcher can actually read.
 */

import { RUNNING_HEADER_RE, extractFootnotes, findSecHeadings } from "@/utils/fiscalAnalysisLayout";

export const FISCAL_ANALYSES_SOURCE =
  "Michigan House and Senate Fiscal Agency Analyses";

export const FISCAL_ANALYSIS_DISCLAIMER =
  "Staff fiscal and policy analysis from the House or Senate Fiscal Agency. This is not enacted law and is not a Mackinac Center position.";

export const FISCAL_DOCUMENT_TYPE = "fiscal_agency_analysis";

export type FiscalBillRef = {
  type?: string;
  number?: string | number;
  cycle?: string;
  bill_type?: string;
  bill_number?: string | number;
};

export type FiscalPublicActRef = {
  year?: number;
  number?: number;
  subject?: string;
  effective_date?: string;
};

type FiscalLike = {
  source?: string;
  document_type?: string;
  title?: string;
  content?: string;
  agency?: string;
  analysis_stage?: string;
  analysis_date?: string;
  file_url?: string;
  source_url?: string;
  bills?: FiscalBillRef[];
  public_acts?: FiscalPublicActRef[];
  page_count?: number;
  disclaimer?: string;
  session?: string;
  link_text?: string;
};

const FALLBACK_TITLE_RE = /^(HFA|SFA|Fiscal)\s+analysis of\b/i;

const BILL_START_RE = /(?:S\.B\.|H\.B\.|Senate Bill|House Bill)\s+\d+/i;

const LETTERHEAD_PATTERNS: RegExp[] = [
  // Before the page stamp: a header with no stage is only found by the
  // "Page N of M" that follows it.
  RUNNING_HEADER_RE,
  /\bPage\s+\d+\s+of\s+\d+(?:\s+Pages?)?\b/gi,
  /\b(?:sb|hb)\s*\d+\s*\/\s*\d{2,4}\b/gi,
  /\bLegislative Analysis\b/gi,
  // Older House letterhead: "Mitchell Bean, Director Phone: (517) 373-8080",
  // "Mary Ann Cleary, Director Phone: …".
  /\b[A-Z][a-z]+(?:\s+(?:[A-Z]\.|[A-Z][a-z]+)){1,2},\s+Director(?=\s+Phone:)/g,
  /\bPhone:\s*\(\d{3}\)\s*\d{3}-\d{4}\b/gi,
  /https?:\/\/www\.house\.mi\.gov\/hfa\/?/gi,
  /\bAnalysis available (?:at|@)(?:\s+https?:\/\/www\.(?:legislature\.mi\.gov|michiganlegislature\.org)\/?)?/gi,
  /\bBill Analysis @\s+\S+/gi,
  // Senate Fiscal Agency file path at the foot of a page: "S1112\s824sa.",
  // "A0102\s1005ea", "S0304\S4930SA", "SAS\1920\s6116sa", "SAS\Floor2324\hb4084",
  // "floor\sb992a".
  /(?<![\w\\])(?:SAS\\)?(?:[SAH]?\d{4}|[Ff]loors?\d{0,4}|[a-z]{1,8})\\[A-Za-z]{1,4}\d{1,6}[A-Za-z]{0,3}\b\.?/g,
  /[■▪]/g,
  /\bHouse Fiscal Agency\s+\d{1,3}\s+\d{1,2}\/\d{1,2}\/\d{2,4}\b/gi,
];

type SectionSpec = {
  re: RegExp;
  heading: string;
  level: 2 | 3;
};

const SECTION_SPECS: SectionSpec[] = [
  {
    re: /ARGUMENTS\s*\(\s*Please note:[\s\S]*?legislation\.\)/i,
    heading: "Arguments",
    level: 2,
  },
  { re: /\bBACKGROUND AND DISCUSSION:?/g, heading: "Background and Discussion", level: 2 },
  { re: /\bTHE APPARENT PROBLEM\b/g, heading: "The Apparent Problem", level: 2 },
  { re: /\bTHE CONTENT OF THE BILL\b/g, heading: "The Content of the Bill", level: 2 },
  { re: /\bBRIEF DISCUSSION\b/g, heading: "Brief Discussion", level: 2 },
  { re: /\bRATIONALE\b/g, heading: "Rationale", level: 2 },
  { re: /(?<![Tt]he )\bCONTENT\b(?!\s+portion\b)/g, heading: "Content", level: 2 },
  { re: /(?<!see )\bBACKGROUND:?/g, heading: "Background", level: 2 },
  { re: /\bSUMMARY:/g, heading: "Summary", level: 2 },
  { re: /\bFISCAL IMPACT:?/g, heading: "Fiscal Impact", level: 2 },
  { re: /\bFY 20\d\d-\d\d Appropriation Items\b/g, heading: "Appropriation Items", level: 2 },
  { re: /\bFY 20\d\d-\d\d Boilerplate Items\b/g, heading: "Boilerplate Items", level: 2 },
  { re: /\bBoilerplate Items\b/g, heading: "Boilerplate Items", level: 2 },
  { re: /\bSupporting Argument\b/g, heading: "Supporting Argument", level: 3 },
  { re: /\bOpposing Argument\b/g, heading: "Opposing Argument", level: 3 },
  { re: /\bResponse:\s*/g, heading: "Response", level: 3 },
  { re: /\bLegislative Analysts?:/g, heading: "Legislative Analyst", level: 3 },
  { re: /\bFiscal Analysts?:/gi, heading: "Fiscal Analyst", level: 3 },
];

const META_LABEL_RE =
  /\b(Sponsor|Senate Committee|House Committee|Date Completed|Committee):\s*/g;

export function isFiscalAnalysisDocument(
  doc: { source?: string; document_type?: string } | null | undefined
): boolean {
  if (!doc) return false;
  if ((doc.document_type || "") === FISCAL_DOCUMENT_TYPE) return true;
  const source = (doc.source || "").trim();
  return source === FISCAL_ANALYSES_SOURCE || /fiscal agency analyses/i.test(source);
}

export function formatFiscalAgencyLabel(agency?: string | null): string {
  const key = (agency || "").trim().toUpperCase();
  if (key === "HFA") return "House Fiscal Agency";
  if (key === "SFA") return "Senate Fiscal Agency";
  return agency?.trim() || "";
}

export function formatFiscalStageLabel(stage?: string | null): string {
  const raw = (stage || "").trim();
  if (!raw || raw.toLowerCase() === "unspecified") return "";
  return raw.replace(/^as\s+/i, "As ").replace(/\b\w/g, (ch) => ch.toUpperCase());
}

export function formatFiscalBillLabel(bill: FiscalBillRef): string {
  const kind = String(bill.type || bill.bill_type || "").toUpperCase();
  const rawNumber = String(bill.number ?? bill.bill_number ?? "").trim();
  const number = rawNumber.replace(/^0+/, "") || rawNumber;
  if (kind && number) return `${kind} ${number}`;
  return [kind, number].filter(Boolean).join(" ");
}

export function formatFiscalActLabel(act: FiscalPublicActRef): string {
  if (act.year == null || act.number == null) return "";
  return `Public Act ${act.number} of ${act.year}`;
}

export function formatFiscalDate(value?: string | null): string {
  if (!value) return "";
  const match = String(value).match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return String(value);
  const date = new Date(`${match[1]}-${match[2]}-${match[3]}T12:00:00`);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleDateString(undefined, {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}

function collapseWs(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

function stripLetterhead(text: string): string {
  let out = text;
  for (const pattern of LETTERHEAD_PATTERNS) {
    out = out.replace(pattern, " ");
  }
  out = out.replace(/^(?:House|Senate)\s+Fiscal\s+Agency\s+/i, "");
  // Leftover first-page agency stamp sitting in front of an ALL-CAPS title.
  out = out.replace(/\b(?:House|Senate)\s+Fiscal\s+Agency\s+(?=[A-Z0-9][A-Z0-9'’.,&/-]{2,}\s)/g, "");
  return collapseWs(out);
}

function stripFooter(text: string): string {
  return collapseWs(
    text.replace(
      /\s*This analysis was prepared by nonpartisan[\s\S]*?(?:legislative intent\.|$)/i,
      " "
    )
  );
}

function isMostlyCaps(value: string): boolean {
  const letters = value.replace(/[^A-Za-z]/g, "");
  if (!letters) return false;
  return value.replace(/[^A-Z]/g, "").length / letters.length >= 0.85;
}

function extractCapsTitle(text: string): { title: string; rest: string } {
  const bill = text.search(BILL_START_RE);
  if (bill <= 0) return { title: "", rest: text };
  const before = text.slice(0, bill).trim();
  const capsRun = before.match(
    /((?:[A-Z0-9“”"'][A-Z0-9“”"'’.,&/-]*\s+)*[A-Z0-9“”"'][A-Z0-9“”"'’.,&/-]*)\s*$/
  );
  const candidate = (capsRun?.[1] || before).trim();
  if (candidate.length < 6 || candidate.length > 120 || !isMostlyCaps(candidate)) {
    return { title: "", rest: text };
  }
  return { title: candidate, rest: text.slice(bill).trim() };
}

function formatLeadLine(lead: string): string {
  const match = lead.match(
    /^((?:S\.B\.|H\.B\.)\s+\d+:\s+)([A-Z][A-Z0-9 /,-]{6,80}?)\s+((?:Senate|House) Bill\b.*)$/
  );
  if (match) {
    return `*${match[1]}${match[2].trim()}*\n\n*${match[3].trim()}*`;
  }
  return `*${lead}*`;
}

function splitMetaAndBody(text: string): { lead: string; meta: string[]; body: string } {
  META_LABEL_RE.lastIndex = 0;
  const first = META_LABEL_RE.exec(text);
  const completeTo = text.match(/\bComplete to\s+(\d{1,2}[/-]\d{1,2}[/-]\d{2,4})\b/i);
  const enacted = text.match(/\(\s*Enacted as Public Act\s+\d+\s+of\s+\d{4}\s*\)/i);

  const cutCandidates = [first?.index, completeTo?.index]
    .filter((index): index is number => typeof index === "number");
  const cut = cutCandidates.length ? Math.min(...cutCandidates) : -1;

  if (cut < 0) {
    return { lead: text, meta: [], body: "" };
  }

  const lead = text.slice(0, cut).trim();
  const remainder = text.slice(cut).trim();
  const meta: string[] = [];

  const labelRe = new RegExp(META_LABEL_RE.source, "g");
  const hits = [...remainder.matchAll(labelRe)];
  if (hits.length === 0) {
    return { lead, meta, body: remainder };
  }

  const firstSection = findFirstSectionIndex(remainder);
  const metaEnd = firstSection >= 0 ? firstSection : remainder.length;
  const metaBlock = remainder.slice(0, metaEnd);
  const body = remainder.slice(metaEnd).trim();

  const labels = [...metaBlock.matchAll(new RegExp(META_LABEL_RE.source, "g"))];
  for (let i = 0; i < labels.length; i += 1) {
    const label = labels[i][1];
    const valueStart = (labels[i].index || 0) + labels[i][0].length;
    const valueEnd = i + 1 < labels.length ? labels[i + 1].index || metaBlock.length : metaBlock.length;
    let value = metaBlock.slice(valueStart, valueEnd).trim();
    value = value.replace(/\bComplete to\s+\d{1,2}[/-]\d{1,2}[/-]\d{2,4}\b/i, "").trim();
    value = value.replace(/\(\s*Enacted as Public Act[\s\S]*?\)/i, "").trim();
    value = value.replace(/(?<!\bJr|\bSr|\bInc)[.;]\s*$/, "");
    if (value) meta.push(`**${label}:** ${value}`);
  }

  if (completeTo) {
    meta.push(`**Completed:** ${completeTo[1]}`);
  }
  if (enacted) {
    meta.push(enacted[0].replace(/^\(|\)$/g, "").trim());
  }

  return { lead, meta, body };
}

function findFirstSectionIndex(text: string): number {
  let earliest = -1;
  for (const spec of SECTION_SPECS) {
    const re = new RegExp(spec.re.source, spec.re.flags.includes("g") ? spec.re.flags : `${spec.re.flags}g`);
    const match = re.exec(text);
    if (match && match.index >= 0 && (earliest < 0 || match.index < earliest)) {
      earliest = match.index;
    }
  }
  return earliest;
}

function collectSectionMarkers(text: string): Array<{ start: number; end: number; heading: string; level: 2 | 3 }> {
  const markers: Array<{ start: number; end: number; heading: string; level: 2 | 3 }> = [];
  for (const spec of SECTION_SPECS) {
    const re = new RegExp(spec.re.source, spec.re.flags.includes("g") ? spec.re.flags : `${spec.re.flags}g`);
    let match = re.exec(text);
    while (match) {
      markers.push({
        start: match.index,
        end: match.index + match[0].length,
        heading: spec.heading,
        level: spec.level,
      });
      match = re.exec(text);
    }
  }
  markers.sort((a, b) => a.start - b.start || b.end - a.end);
  const kept: typeof markers = [];
  let lastEnd = -1;
  for (const marker of markers) {
    if (marker.start < lastEnd) continue;
    kept.push(marker);
    lastEnd = marker.end;
  }
  return kept;
}

const LIST_DASH_RE =
  /\s+--\s+(?=(?:Beginning|Require|Requires|Authorize|Specify|Modify|Increase|Prohibit|Allow|Create|Establish|Amend|Provide|Delete|Repeal|Designate|The |A |An |After |One |Two |Identifying )\b)/g;

function formatDashedLists(text: string): string {
  if (!/\s+--\s+/.test(text)) return text;
  // Budget grids use `--` as an empty percent-change cell. Only promote
  // SFA-style narrative dashes (`-- Beginning…`, `-- Require the…`).
  const converted = text.replace(/:\s*--\s+/g, ":\n\n- ").replace(LIST_DASH_RE, "\n- ");
  return converted.replace(
    /^(- .+?[.!?])\s+([A-Z][a-z].{20,})$/gm,
    "$1\n\n$2"
  );
}

function formatBoilerplateSections(text: string): string {
  return text.replace(/\s+(Sec\.\s+\d+\.)/g, "\n\n$1");
}

function paragraphize(text: string): string {
  if (!text.trim()) return "";
  if (text.includes("\n- ")) {
    return text
      .split("\n")
      .map((line) => (line.startsWith("- ") ? line : wrapSentences(line)))
      .join("\n");
  }
  return wrapSentences(text);
}

const ABBREV_BEFORE_PERIOD =
  /(?:\b(?:Jr|Sr|Hr|Mr|Mrs|Ms|Dr|Sen|Rep|No|vs|etc|al|Inc|LLC|St|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec|U\.S)|[A-Z])$/;

function wrapSentences(text: string): string {
  let out = "";
  const re = /([.!?])\s+(?=[A-Z(“"])/g;
  let last = 0;
  let match = re.exec(text);
  while (match) {
    const before = text.slice(last, match.index + 1);
    const token = before.replace(/.*\s+/s, "").replace(/[.!?”"]+$/, "");
    if (ABBREV_BEFORE_PERIOD.test(token)) {
      match = re.exec(text);
      continue;
    }
    out += text.slice(last, match.index + 1) + "\n\n";
    last = match.index + match[0].length;
    match = re.exec(text);
  }
  out += text.slice(last);
  return out
    .replace(/([.!?]\))\s+(?=[A-Z])/g, "$1\n\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function renderWithSecHeadings(text: string): string {
  const headings = findSecHeadings(text);
  if (!headings.length) return paragraphize(text);
  const parts: string[] = [paragraphize(text.slice(0, headings[0].start).trim())];
  headings.forEach((heading, i) => {
    parts.push(`### ${heading.heading}`);
    const next = i + 1 < headings.length ? headings[i + 1].start : text.length;
    parts.push(paragraphize(text.slice(heading.end, next).trim()));
  });
  return parts.filter(Boolean).join("\n\n");
}

function renderSectionBody(raw: string): string {
  const cleaned = collapseWs(raw);
  if (!cleaned) return "";
  const cited = cleaned
    .replace(/\s+(Proposed MCL\b)/g, "\n\n$1")
    .replace(/\s+(MCL\s+\d)/g, "\n\n$1");
  const listed = formatBoilerplateSections(formatDashedLists(cited));
  return renderWithSecHeadings(listed);
}

export function extractFiscalHeading(rawContent?: string | null): string {
  if (!rawContent) return "";
  const cleaned = stripFooter(stripLetterhead(collapseWs(rawContent)));
  return extractCapsTitle(cleaned).title;
}

export function resolveFiscalAnalysisTitle(
  doc: FiscalLike,
  fallback?: string
): string {
  const stored = (doc.title || "").trim();
  if (stored && !FALLBACK_TITLE_RE.test(stored)) return stored;
  const extracted = extractFiscalHeading(doc.content);
  if (extracted) return extracted;
  return stored || fallback || "Fiscal agency analysis";
}

export function formatFiscalAnalysisBody(raw?: string | null): string {
  if (!raw || !raw.trim()) return "";

  // Footnotes are found by the running header that follows them, so they come
  // out before the letterhead is stripped.
  const { text: withoutNotes, notes } = extractFootnotes(collapseWs(raw));
  const cleaned = stripFooter(stripLetterhead(withoutNotes)).replace(
    /\(\s*For more information,\s*see BACKGROUND\.?\s*\)/gi,
    "(For more information, see Background)"
  );
  if (!cleaned) return "";

  const body = formatAnalysisSections(cleaned);
  return notes.length ? `${body}\n\n## Footnotes\n\n${notes.join("\n\n")}` : body;
}

function formatAnalysisSections(cleaned: string): string {
  const { rest } = extractCapsTitle(cleaned);
  const { lead, meta, body } = splitMetaAndBody(rest || cleaned);
  const blocks: string[] = [];

  if (lead) {
    blocks.push(formatLeadLine(lead));
  }
  if (meta.length) {
    blocks.push(meta.join("\n\n"));
  }

  const sectionSource = body || (meta.length ? "" : rest || cleaned);
  const markers = collectSectionMarkers(sectionSource);
  if (markers.length === 0) {
    const leftover = renderSectionBody(sectionSource);
    if (leftover) blocks.push(leftover);
    return blocks.join("\n\n").trim();
  }

  const preface = sectionSource.slice(0, markers[0].start).trim();
  if (preface) {
    const rendered = renderSectionBody(preface);
    if (rendered) blocks.push(rendered);
  }

  for (let i = 0; i < markers.length; i += 1) {
    const marker = markers[i];
    const end = i + 1 < markers.length ? markers[i + 1].start : sectionSource.length;
    const hashes = marker.level === 3 ? "###" : "##";
    const sectionBody = renderSectionBody(sectionSource.slice(marker.end, end));
    blocks.push(sectionBody ? `${hashes} ${marker.heading}\n\n${sectionBody}` : `${hashes} ${marker.heading}`);
  }

  return blocks.join("\n\n").trim();
}

export function fiscalViewerChrome(doc: FiscalLike, fallbackTitle?: string): {
  title: string;
  division: string;
  sourceUrl?: string;
  analysisDate?: string;
} {
  const agency = formatFiscalAgencyLabel(doc.agency);
  const stage = formatFiscalStageLabel(doc.analysis_stage);
  const division =
    [agency, stage].filter(Boolean).join(" · ") || "Fiscal Agency Analysis";
  return {
    title: resolveFiscalAnalysisTitle(doc, fallbackTitle),
    division,
    sourceUrl: doc.file_url || doc.source_url || undefined,
    analysisDate: formatFiscalDate(doc.analysis_date) || undefined,
  };
}
