/**
 * The summary the API sends as a Mackinac article's top-level `content`
 * (`_format_document_response` in the backend): "Source: … Title: … By: <author>".
 */
const API_SUMMARY = /^\s*Source:\s*Mackinac Website Publications\/Articles:/i;

/**
 * The text to show for a Mackinac article that has no HTML (PIP-1426): its
 * own text from `raw_data`, else the top-level `content` when that is the
 * article's text and not the API's summary, which ends "By: <author>" and
 * would print "By: nan" for an unknown author. Never that summary, whether or
 * not the document came with `raw_data`.
 */
export function mackinacArticleText(rawContent: unknown, topContent: unknown): string {
  for (const candidate of [rawContent, topContent]) {
    if (typeof candidate !== "string" || !candidate.trim()) continue;
    if (API_SUMMARY.test(candidate)) continue;
    return candidate;
  }
  return "No content available";
}
