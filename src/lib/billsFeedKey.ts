/**
 * The feed list's React Query key, built here and read back here, so code that
 * refreshes department-filtered lists (PIP-1525) cannot drift from how
 * `useBills` keys them.
 */

/** Every feed list sits under this prefix; invalidating it refreshes them all. */
export const BILLS_FEED_KEY = ["bills", "feed"] as const;

/** A feed list's key: the prefix, then its filters object. */
export function billsFeedKey<Filters extends object>(filters: Filters) {
  return [...BILLS_FEED_KEY, filters] as const;
}

/**
 * The departments a feed key filters by, or [] for a key that has none (no
 * department filter, or another query under the prefix).
 */
export function departmentsOfFeedKey(queryKey: readonly unknown[]): string[] {
  const filters = queryKey[2];
  if (!filters || typeof filters !== "object") return [];
  const department = (filters as { department?: unknown }).department;
  return Array.isArray(department)
    ? department.filter((slug): slug is string => typeof slug === "string")
    : [];
}
