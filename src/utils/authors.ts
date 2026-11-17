/**
 * Bylines from ingested records (PIP-1426). An empty author cell can arrive
 * as text, most often "nan" (how pandas writes an empty value), so those
 * words are not names. The list and the rule match the backend's
 * (`_MISSING_AUTHORS` and `publication_author` in `agentic_chat/tools.py`),
 * so the viewer and the chat agree on who wrote what.
 */
import { htmlToText } from "./htmlText.ts";

const NOT_A_NAME = new Set(["", "nan", "none", "null", "n/a", "na"]);

/** Text that stands for no value: blank, or a missing-value word such as "nan". */
export function isMissingValue(value: string): boolean {
  return NOT_A_NAME.has(value.trim().toLowerCase());
}

/** A whole value worth printing: text that is not blank and not a missing-value word. */
export function isRealAuthor(value: unknown): value is string {
  return typeof value === "string" && !isMissingValue(value);
}

/**
 * How pandas writes an empty name part ("Skorup, nan"). Only this lowercase
 * spelling is dropped from inside a name: "Nan", "Na" and "None" are names.
 */
const EMPTY_NAME_PART = "nan";

/** One author as the viewer writes it: its commas spaced as ", " ("Skorup,Jarrett" reads "Skorup, Jarrett"). */
function formatAuthor(name: string): string {
  return name
    .split(",")
    .map((part) => part.trim())
    .filter((part) => part.length > 0 && part !== EMPTY_NAME_PART)
    .join(", ");
}

/**
 * The authors in a field, as plain text for the byline, each one a whole
 * value. Stored values are read as they display first (tags dropped,
 * entities decoded), so "N&#47;A" or "&nbsp;" is no author and "O&#8217;Brien"
 * is one name. A list's items are authors; a string holds one, or several
 * separated by semicolons ("Barnes&amp;Noble; nan" reads "Barnes&Noble").
 * Each author is checked as a whole, as the backend checks the field: "nan"
 * is no author, while "Na, Kim" is a name, because a comma is part of a name
 * ("Last, First"). Inside a name only pandas's empty "nan" part is dropped,
 * and the name is checked again once formatted, so "Jarrett Skorup, nan"
 * reads "Jarrett Skorup" and "nan," is no author.
 */
export function authorNames(value: unknown): string[] {
  const values = Array.isArray(value) ? value : [value];
  return values
    .flatMap((item) => (typeof item === "string" ? htmlToText(item).split(";") : [item]))
    .filter(isRealAuthor)
    .map(formatAuthor)
    .filter(isRealAuthor);
}

/** The authors from the first field that has any real ones. */
export function firstAuthorNames(...fields: unknown[]): string[] {
  for (const field of fields) {
    const names = authorNames(field);
    if (names.length > 0) return names;
  }
  return [];
}
