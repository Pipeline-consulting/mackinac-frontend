/**
 * Display helpers for Michigan Legislature bill text served by
 * `GET /documents/{uuid}` (Supabase `bill_documents`, cited from chat).
 * The backend sends newline-separated plain text in `raw_data.content`.
 */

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

/** Plain bill text -> markdown paragraphs, without accidental lists or headings. */
export function formatBillText(raw?: string | null): string {
  const lines = String(raw || "")
    .split(/\n+/)
    .map((line) => line.replace(/\s+/g, " ").trim())
    .filter(Boolean);
  return lines
    .map((line) => {
      const escaped = line
        .replace(/^(\d+)\.(\s)/, "$1\\.$2")
        .replace(/^([-+*#>])/, "\\$1")
        .replace(/([_*`])/g, "\\$1");
      return escaped.replace(SECTION_LINE_RE, "**$1**$2");
    })
    .join("\n\n");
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
