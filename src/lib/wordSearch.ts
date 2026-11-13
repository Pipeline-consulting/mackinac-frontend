/**
 * Type-to-find for the Bill Tracker's long pick lists (Official Category,
 * PIP-1521; Sponsor, PIP-1522; Committee, PIP-1535).
 */

/** Alphabetical, ignoring case and accents, as the lists are shown. */
export function byName(a: string, b: string): number {
  return a.localeCompare(b, undefined, { sensitivity: "base" });
}

/**
 * Latin letters that do not break down into a plain letter and an accent, so
 * "luk" finds "Łukasz" as "energie" finds "Énergie".
 */
const FOLDED_LETTERS: Record<string, string> = {
  "\u0142": "l", // ł
  "\u00f8": "o", // ø
  "\u00df": "ss", // ß
  "\u0111": "d", // đ
  "\u00e6": "ae", // æ
  "\u0153": "oe", // œ
  "\u00fe": "th", // þ
  "\u0131": "i", // ı
  "\u00f0": "d", // ð (and Ð, once lowercased)
  "\u0127": "h", // ħ
  "\u0167": "t", // ŧ
};

/**
 * Lowercase words without accents or punctuation: "Courts: juries" →
 * ["courts", "juries"]. Letters, marks and digits of any script count, so a
 * name in another alphabet is not dropped or split.
 */
function words(text: string): string[] {
  return text
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(
      /[\u0142\u00f8\u00df\u0111\u00e6\u0153\u00fe\u0131\u00f0\u0127\u0167]/g,
      (letter) => FOLDED_LETTERS[letter]
    )
    // Marks stay part of the word: Latin accents are already gone above, and
    // in other scripts (vowel signs) they belong to the letter before them.
    .split(/[^\p{L}\p{M}\p{N}]+/u)
    .filter(Boolean);
}

export interface Searchable {
  name: string;
  words: string[];
}

/**
 * Each name's words, worked out once rather than on every keystroke. `textOf`
 * is what is shown for a name, when that is not the name itself.
 */
export function toSearchable(
  names: readonly string[],
  textOf: (name: string) => string = (name) => name
): Searchable[] {
  return names.map((name) => ({ name, words: words(textOf(name)) }));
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
