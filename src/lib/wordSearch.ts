/**
 * Type-to-find for the Bill Tracker's long pick lists (Official Category,
 * PIP-1521; Sponsor, PIP-1522).
 */

/** Alphabetical, ignoring case and accents, as the lists are shown. */
export function byName(a: string, b: string): number {
  return a.localeCompare(b, undefined, { sensitivity: "base" });
}

/** Lowercase words without accents or punctuation: "Courts: juries" → ["courts", "juries"]. */
function words(text: string): string[] {
  return text
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
}

export interface Searchable {
  name: string;
  words: string[];
}

/** Each name's words, worked out once rather than on every keystroke. */
export function toSearchable(names: readonly string[]): Searchable[] {
  return names.map((name) => ({ name, words: words(name) }));
}

/**
 * The names where every typed word starts a word of the name, in any order
 * ("court jur" and "jur" find "Courts: juries"; "ord" finds "ordinances" but
 * not "Records"). Names whose words start with the typed words, in order,
 * come first ("court jur" puts "Courts: juries" ahead of "Animals: courts,
 * juries"); each group keeps the list's order. Nothing typed returns the
 * whole list.
 */
export function filterByWordStart(names: readonly Searchable[], query: string): string[] {
  const typed = words(query);
  if (typed.length === 0) return names.map((item) => item.name);
  const leading: string[] = [];
  const rest: string[] = [];
  for (const item of names) {
    const name = item.words;
    if (!typed.every((word) => name.some((part) => part.startsWith(word)))) continue;
    const startsWithQuery = typed.every((word, index) => name[index]?.startsWith(word));
    (startsWithQuery ? leading : rest).push(item.name);
  }
  return [...leading, ...rest];
}
