/**
 * How the feedback portal filters its list (PIP-394). A kudos has no work
 * status (New, Planned, Completed...), so a status filter and its count leave
 * kudos out; "All" still counts everything shown.
 */
import type { IdeaStatus } from "../constants/ideaStatus.ts";
import type { IdeaType } from "../constants/ideaType.ts";

interface FeedbackItem {
  type: IdeaType;
  status: IdeaStatus;
}

export function isKudos(item: { type: IdeaType }): boolean {
  return item.type === "kudos";
}

/** The items a status filter shows: all of them, or the ideas and bugs in that status. */
export function filterByStatus<T extends FeedbackItem>(items: readonly T[], status: IdeaStatus | null): T[] {
  if (!status) return [...items];
  return items.filter((item) => !isKudos(item) && item.status === status);
}

/** The count beside a status filter: what that filter would show. */
export function countForStatus(items: readonly FeedbackItem[], status: IdeaStatus | null): number {
  return filterByStatus(items, status).length;
}
