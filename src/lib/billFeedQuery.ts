import {
  DEFAULT_LEGISLATIVE_CYCLE,
  formatDepartmentParam,
  parseDepartmentParam,
} from "../data/bills.ts";

/** URL params the sidebar owns (the "Clear All Filters" group). */
export const FEED_SIDEBAR_KEYS = [
  "position",
  "priority",
  "department",
  "expert",
  "expert_role",
  "chamber",
  "watch",
  "skipped_committee",
  "tag",
  "all_sessions",
  // Official Category, at the bottom of the pane since PIP-1524. It was in the
  // toolbar, so older saved views list it after `status`; views are compared
  // as canonical strings, so the order change does not matter.
  "impact",
] as const;

/** URL params the toolbar above the list owns (the toolbar "Clear" group). */
export const FEED_TOOLBAR_KEYS = [
  // Primary sponsor's name, next to Saved views (PIP-1522).
  "sponsor",
  // Committee name in any capitalization, or `none` (PIP-1535).
  "committee",
  "status",
  "sort",
] as const;

/** Every param that describes what the feed shows. `bill_id` is deliberately absent. */
export const FEED_QUERY_KEYS = [
  "cycle",
  // The search box in the page header; it has its own clear button.
  "q",
  ...FEED_SIDEBAR_KEYS,
  ...FEED_TOOLBAR_KEYS,
] as const;

type FeedQueryKey = (typeof FEED_QUERY_KEYS)[number];

/**
 * The params that narrow the feed: every one but the session (`cycle`), the
 * search box (`q`) and the sort. The Bills tracked tile lights only when none
 * is set, and clicking it clears them, so a filter added to either group
 * above is covered without touching the tile.
 */
export const FEED_FILTER_KEYS = FEED_QUERY_KEYS.filter(
  (key) => key !== "cycle" && key !== "q" && key !== "sort"
);

const FLAG_KEYS = new Set<string>(["watch", "skipped_committee", "all_sessions"]);

/** True when the feed treats this value the same as the param being absent. */
function isDefaultValue(key: FeedQueryKey, value: string): boolean {
  if (FLAG_KEYS.has(key)) return value !== "1";
  if (key === "q") return false;
  if (key === "cycle") return value === DEFAULT_LEGISLATIVE_CYCLE;
  if (key === "sort") return value === "newest";
  // Matching the assigned expert is what the filter did before flags existed.
  if (key === "expert_role") return value === "assigned";
  return value === "all";
}

/**
 * Stable string for the filters, sort and search in a feed URL: known keys only,
 * fixed order, defaults and `bill_id` dropped. Two URLs that show the same feed
 * give the same string, so it is safe to store and compare.
 */
export function canonicalFeedQuery(
  source: URLSearchParams | string,
  keys: readonly FeedQueryKey[] = FEED_QUERY_KEYS
): string {
  const params = new URLSearchParams(source);
  const out = new URLSearchParams();
  for (const key of keys) {
    const value = normalizeValue(key, params.get(key));
    if (!value || isDefaultValue(key, value)) continue;
    out.set(key, value);
  }
  return out.toString();
}

function normalizeValue(key: FeedQueryKey, raw: string | null): string | null {
  if (key === "q") return raw?.trim() ?? null;
  // One order and only known slugs, so `labor,fiscal` and `fiscal,labor` are
  // the same view. A bare `all` or unknown value means no department filter.
  if (key === "department") return formatDepartmentParam(parseDepartmentParam(raw)) || null;
  // Pre-PIP-1038 links used ?sort=relevance; the feed reads it as relevance_desc.
  if (key === "sort" && raw === "relevance") return "relevance_desc";
  return raw;
}

/**
 * True when the URL names any feed param, even with a default value. Only a
 * URL with none of them is "bare" and gets the saved state restored into it.
 */
export function hasFeedParams(params: URLSearchParams): boolean {
  return FEED_QUERY_KEYS.some((key) => params.has(key));
}

/**
 * Replace `keys` in `params` with their values from `query`, leaving every other
 * param (notably `bill_id`) alone. An empty `query` just clears the keys.
 */
export function applyFeedQuery(
  params: URLSearchParams,
  query: string,
  keys: readonly FeedQueryKey[] = FEED_QUERY_KEYS
): void {
  const incoming = new URLSearchParams(query);
  for (const key of keys) {
    const value = incoming.get(key);
    if (value) params.set(key, value);
    else params.delete(key);
  }
}
