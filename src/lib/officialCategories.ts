/**
 * PIP-1521: the Bill Tracker's Official Category filter. A category is a
 * Legislature subject on `bills.impact_areas` ("Courts: juries"); the UI
 * called them Impact Areas until Michael Van Beek asked for this name. The
 * URL keeps `impact`, so saved views and links still work.
 */

export const OFFICIAL_CATEGORY_LABEL = "Official Category";
export const ALL_OFFICIAL_CATEGORIES_LABEL = "All Official Categories";

/**
 * The most rows the list draws at once. One session has ~1,000 categories,
 * so it scrolls in full; all sessions have ~9,800, which are found by typing.
 */
export const OFFICIAL_CATEGORY_LIST_LIMIT = 1000;

function byName(a: string, b: string): number {
  return a.localeCompare(b, undefined, { sensitivity: "base" });
}

/**
 * Every category on these bills, once each, in alphabetical order. Values are
 * kept exactly as stored: the feed filters with an exact array match, so a
 * cleaned-up name would find no bills.
 */
export function collectOfficialCategories(
  rows: readonly { impact_areas: readonly string[] | null }[]
): string[] {
  const categories = new Set<string>();
  for (const row of rows) {
    for (const area of row.impact_areas ?? []) {
      if (area.trim()) categories.add(area);
    }
  }
  return [...categories].sort(byName);
}

/** The database's list (PIP-1521 function), in the same order as the fallback. */
export function sortOfficialCategories(categories: readonly string[]): string[] {
  return categories.filter((category) => category.trim()).sort(byName);
}

/** Lowercase words without accents or punctuation: "Courts: juries" → ["courts", "juries"]. */
function words(text: string): string[] {
  return text
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
}

export interface SearchableCategory {
  name: string;
  words: string[];
}

/** Each category's words, worked out once rather than on every keystroke. */
export function toSearchableCategories(categories: readonly string[]): SearchableCategory[] {
  return categories.map((name) => ({ name, words: words(name) }));
}

/**
 * The categories where every typed word starts a word of the name, in any
 * order ("court jur" and "jur" find "Courts: juries"; "ord" finds
 * "ordinances" but not "Records"). Names whose words start with the typed
 * words, in order, come first ("court jur" puts "Courts: juries" ahead of
 * "Animals: courts, juries"); each group stays alphabetical. Nothing typed
 * returns the whole list.
 */
export function filterOfficialCategories(
  categories: readonly SearchableCategory[],
  query: string
): string[] {
  const typed = words(query);
  if (typed.length === 0) return categories.map((category) => category.name);
  const leading: string[] = [];
  const rest: string[] = [];
  for (const category of categories) {
    const name = category.words;
    if (!typed.every((word) => name.some((part) => part.startsWith(word)))) continue;
    const startsWithQuery = typed.every((word, index) => name[index]?.startsWith(word));
    (startsWithQuery ? leading : rest).push(category.name);
  }
  return [...leading, ...rest];
}
