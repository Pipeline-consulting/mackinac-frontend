/**
 * Escaping for plain document text rendered through ReactMarkdown (AG opinions,
 * bill text), so the text shows as written instead of as formatting.
 */

/** Characters ReactMarkdown would otherwise read as formatting. */
const MARKDOWN_SPECIALS = /([\\`*_[\]<>~|])/g;

/** Escapes formatting characters anywhere in a run of text. */
export function escapeMarkdownInline(text: string): string {
  return text.replace(MARKDOWN_SPECIALS, "\\$1");
}

/** A paragraph must not open a list or heading by accident ("1. ", "1) ", "- ", "# "). */
export function escapeMarkdownLineStart(paragraph: string): string {
  return paragraph.replace(/^(\d+)([.)])(\s)/, "$1\\$2$3").replace(/^([-+#])/, "\\$1");
}

export function escapeMarkdown(paragraph: string): string {
  return escapeMarkdownLineStart(escapeMarkdownInline(paragraph));
}
