/**
 * PIP-1525: the departments a user follows, saved as one row each. Changing
 * the picker adds the new ones and removes the dropped ones, so nothing else
 * the user follows is touched.
 */
export function followChanges(
  current: readonly string[],
  next: readonly string[]
): { add: string[]; remove: string[] } {
  const had = new Set(current);
  const wants = new Set(next);
  return {
    add: [...wants].filter((slug) => !had.has(slug)),
    remove: [...had].filter((slug) => !wants.has(slug)),
  };
}
