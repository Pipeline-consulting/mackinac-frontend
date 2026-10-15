/**
 * Display helpers for Michigan Legislature bill text served by
 * `GET /documents/{uuid}` (Supabase `bill_documents`, cited from chat).
 * The backend sends the page body in `raw_data.html_content` and a plain-text
 * copy in `raw_data.content`. The plain text puts a line break between every
 * text fragment, so paragraphs are rebuilt from the HTML when it is there.
 */

import {
  billHtmlBlocks,
  hasReadableBillText,
  type BillTextBlock,
  type BillTextRun,
} from "@/utils/billTextHtml";
import { escapeMarkdownInline, escapeMarkdownLineStart } from "@/utils/markdownEscape";

export const BILLS_SOURCE = "Michigan Legislature Bills";

export const BILL_DOCUMENT_TYPE = "michigan_bill_text";

export const BILL_TEXT_DISCLAIMER =
  "Bill text from the Michigan Legislature. A bill is a proposal, not enacted law, unless it has become a Public Act.";

type BillLike = {
  source?: string;
  document_type?: string;
  title?: string;
  bill_label?: string;
  legislative_cycle?: string;
  version_label?: string;
  status?: string;
  source_url?: string;
};

export function isBillDocument(
  doc: { source?: string; document_type?: string } | null | undefined
): boolean {
  if (!doc) return false;
  if ((doc.document_type || "") === BILL_DOCUMENT_TYPE) return true;
  return (doc.source || "").trim() === BILLS_SOURCE;
}

const SECTION_LINE_RE = /^((?:Enacting\s+)?[Ss]ec(?:tion|\.)\s+[\w.-]+\.?)(\s|$)/;

/**
 * Struck and new text are written as links to these two addresses, and
 * `ContentParser` renders them as `<del>` and `<strong>`. `~~` and `**` cannot
 * mark punctuation that touches a word ("care**.**" stays literal), and an
 * amendment that only adds a period or a comma is common.
 */
export const BILL_STRIKE_HREF = "#~-";
export const BILL_NEW_HREF = "#~+";

function runsToMarkdown(runs: BillTextRun[]): string {
  return runs
    .map((run) => {
      if (!run.mark || !run.text.trim()) return escapeMarkdownInline(run.text);
      // Edge spaces stay outside the mark, so a strike line does not run over them.
      const [, lead, core, trail] = run.text.match(/^(\s*)([\s\S]*?)(\s*)$/) ?? ["", "", run.text, ""];
      const href = run.mark === "strike" ? BILL_STRIKE_HREF : BILL_NEW_HREF;
      return `${lead}[${escapeMarkdownInline(core)}](${href})${trail}`;
    })
    .join("");
}

function paragraphToMarkdown(runs: BillTextRun[]): string {
  const line = escapeMarkdownLineStart(runsToMarkdown(runs));
  // "Sec. 57e." opens a section; bold it unless the paragraph is already new text.
  return runs[0]?.mark ? line : line.replace(SECTION_LINE_RE, "**$1**$2");
}

function tableToMarkdown(rows: BillTextRun[][][]): string {
  const width = Math.max(...rows.map((row) => row.length));
  const line = (cells: string[]) =>
    `| ${Array.from({ length: width }, (_, i) => cells[i] ?? "").join(" | ")} |`;
  const [head, ...body] = rows.map((row) => row.map((cell) => runsToMarkdown(cell)));
  return [line(head), line(Array(width).fill("---")), ...body.map(line)].join("\n");
}

export function billBlocksToMarkdown(blocks: BillTextBlock[]): string {
  return blocks
    .map((block) => (block.kind === "table" ? tableToMarkdown(block.rows) : paragraphToMarkdown(block.runs)))
    .filter(Boolean)
    .join("\n\n");
}

// A line of the plain-text copy that starts a new paragraph: a subsection or
// list marker ("(h)", "(1)", "( ii )", also alone on its line), a section, or
// an all-caps heading of at least six capitals ("APPROPRIATIONS", not a
// wrapped "MCL 333.20155").
const PARAGRAPH_START_RE =
  /^(?:\(\s*[a-z0-9]{1,5}\s*\)(?:\s|$)|(?:Enacting\s+)?[Ss]ec(?:tion|\.)\s+\d|A bill to\b|(?=(?:[^A-Z]*[A-Z]){6})[A-Z0-9][A-Z0-9 .,:;'"()&-]{5,}$)/;
// Stored in any case ("the peoplE of the state of michigan enact:").
const ENACTMENT_RE = /^the people of the state of michigan enact/i;
const NUMBER_LINE_RE = /^\d{1,3}$/;

/**
 * Margin line numbers come out as a run of number-only lines (1, 2, 3, …). A
 * lone number line is bill text cut out of its sentence ("aged" / "16" /
 * "years"), so only numbers next to their neighbour in the count are dropped.
 * A real counting run in the text (a flattened "1 / 2 / 3" table column) is
 * dropped too; that only matters on this fallback, without the page HTML.
 */
function withoutLineNumbers(lines: string[]): string[] {
  const value = (i: number) => (NUMBER_LINE_RE.test(lines[i] ?? "") ? Number(lines[i]) : NaN);
  return lines.filter((line, i) => {
    const n = value(i);
    return Number.isNaN(n) || (Math.abs(value(i - 1) - n) !== 1 && Math.abs(value(i + 1) - n) !== 1);
  });
}

/**
 * Plain bill text -> markdown paragraphs. Only used when the page HTML is
 * missing: line breaks in this copy are not paragraph breaks, so lines are
 * joined until one opens a new subsection or section.
 */
export function formatBillText(raw?: string | null): string {
  const lines = withoutLineNumbers(
    String(raw || "")
      .split(/\n+/)
      .map((line) => line.replace(/\s+/g, " ").trim())
      .filter(Boolean)
  );
  const paragraphs: string[] = [];
  for (const line of lines) {
    if (!paragraphs.length || PARAGRAPH_START_RE.test(line) || ENACTMENT_RE.test(line)) paragraphs.push(line);
    else paragraphs[paragraphs.length - 1] += ` ${line}`;
  }
  return paragraphs
    .map((paragraph) => paragraphToMarkdown([{ text: paragraph }]))
    .join("\n\n");
}

/**
 * Bill text for the viewer: from the page HTML when it holds bill text (not a
 * blank or firewall page, the same check as the Full text tab).
 */
export function formatBillBody(html?: string | null, text?: string | null): string {
  const blocks = html && hasReadableBillText(html) ? billHtmlBlocks(html) : null;
  if (blocks && blocks.length) return billBlocksToMarkdown(blocks);
  return formatBillText(text);
}

export function billViewerChrome(doc: BillLike | null | undefined): {
  title: string;
  division: string;
  sourceUrl?: string;
  analysisDate?: string;
} | null {
  if (!isBillDocument(doc) || !doc) return null;
  const label = [doc.bill_label, doc.legislative_cycle ? `(${doc.legislative_cycle})` : ""]
    .filter(Boolean)
    .join(" ");
  return {
    title: doc.title || label || "Michigan bill",
    division: [doc.version_label, doc.status].filter(Boolean).join(" · ") || "Michigan Legislature",
    sourceUrl: doc.source_url || undefined,
  };
}
