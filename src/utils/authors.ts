/**
 * Bylines from ingested records (PIP-1426). An empty author cell can arrive
 * as text, most often "nan" (how pandas writes an empty value), so those
 * words are not names. The list and the rule match the backend's
 * (`_MISSING_AUTHORS` and `publication_author` in `agentic_chat/tools.py`),
 * so the viewer and the chat agree on who wrote what.
 */
const NOT_A_NAME = new Set(["", "nan", "none", "null", "n/a", "na"]);

/** A whole value worth printing: text that is not blank and not a missing-value word. */
export function isRealAuthor(value: unknown): value is string {
  return typeof value === "string" && !NOT_A_NAME.has(value.trim().toLowerCase());
}

/** A semicolon that does not end an entity such as `&#8217;`: it separates authors. */
const AUTHOR_SEPARATOR = /(?<!&#?[a-z0-9]+);/i;

/** One author as the viewer writes it: its commas spaced as ", " ("Skorup,Jarrett" reads "Skorup, Jarrett"). */
function formatAuthor(name: string): string {
  return name
    .split(",")
    .map((part) => part.trim())
    .filter((part) => part.length > 0)
    .join(", ");
}

/**
 * The authors in a field, for the byline, each one a whole value. A list's
 * items are authors; a string holds one, or several separated by semicolons.
 * Each author is checked as a whole, as the backend checks the field: "nan"
 * is no author, while "Na, Kim" is a name, because a comma is part of a name
 * ("Last, First") and is never a place to split it. So "Jarrett Skorup; nan"
 * keeps only Jarrett Skorup. Cleaning the result again changes nothing.
 */
export function authorNames(value: unknown): string[] {
  const values = Array.isArray(value) ? value : [value];
  return values
    .flatMap((item) => (typeof item === "string" ? item.split(AUTHOR_SEPARATOR) : [item]))
    .filter(isRealAuthor)
    .map(formatAuthor)
    .filter((name) => name.length > 0);
}
