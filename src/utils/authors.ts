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

/** A comma, or a semicolon that does not end an entity such as `&#8217;`. */
const SEPARATOR = /,|(?<!&#?[a-z0-9]+);/i;

/**
 * The author values in a field, for the byline. Whether the author is
 * missing is decided on the whole value, as the backend does: "nan" is no
 * author, while "Na, Kim" is a name. Each item of a list is a whole value; a
 * string is one value, its commas and semicolons written ", " as the viewer
 * always showed them. Values stay whole, so cleaning them again changes nothing.
 */
export function authorNames(value: unknown): string[] {
  const values = Array.isArray(value) ? value : [value];
  return values.filter(isRealAuthor).map((name) =>
    name
      .split(SEPARATOR)
      .map((part) => part.trim())
      .filter((part) => part.length > 0)
      .join(", ")
  );
}
