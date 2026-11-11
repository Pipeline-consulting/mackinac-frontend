/**
 * PIP-1521: the Bill Tracker's Official Category filter. A category is a
 * Legislature subject on `bills.impact_areas` ("Courts: juries"); the UI
 * called them Impact Areas until Michael Van Beek asked for this name. The
 * URL keeps `impact`, so saved views and links still work.
 */

import { byName } from "./wordSearch.ts";

export const OFFICIAL_CATEGORY_LABEL = "Official Category";
export const ALL_OFFICIAL_CATEGORIES_LABEL = "All Official Categories";

/**
 * The database's list (PIP-1521 function) in alphabetical order, ignoring
 * case. Values are kept exactly as stored: the feed filters with an exact
 * array match, so a cleaned-up name would find no bills.
 */
export function sortOfficialCategories(categories: readonly string[]): string[] {
  return categories.filter((category) => category.trim()).sort(byName);
}
