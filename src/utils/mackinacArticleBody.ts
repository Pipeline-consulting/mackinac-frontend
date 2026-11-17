import { isMissingValue } from "./authors.ts";

/**
 * The summary the API sends as a Mackinac article's top-level `content`
 * (`_format_document_response` in the backend): "Source: … Title: … By: <author>".
 */
const API_SUMMARY = /^\s*Source:\s*Mackinac\b/i;

/**
 * The text to show for a Mackinac article that has no HTML (PIP-1426). When
 * the document has `raw_data`, its top-level `content` is the API's summary,
 * which ends "By: <author>" and would print "By: nan" for an unknown author,
 * so only the raw copy's text is used, however the summary is worded. A
 * document without `raw_data` uses its own `content`, unless that is shaped
 * like the summary. Nothing usable, including pandas's "nan" for an empty
 * cell, is "No content available".
 */
export function mackinacArticleText(
  rawData: { content?: unknown } | null | undefined,
  topContent: unknown
): string {
  const text = rawData ? rawData.content : topContent;
  if (typeof text !== "string" || isMissingValue(text)) return "No content available";
  if (!rawData && API_SUMMARY.test(text)) return "No content available";
  return text;
}
