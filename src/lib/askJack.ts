import type { AskJackPage } from "../types/askJack.ts";

/** The Research API refuses a list longer than this. */
export const MAX_VISIBLE_BILLS = 25;
const MAX_FILTERS_LENGTH = 600;
const TITLE_QUESTION_LENGTH = 50;

/** "Status: In committee; Priority: High", leaving out the filters that are off. */
export function filterSummary(filters: [name: string, value: string | false | null | undefined][]): string {
  return filters
    .filter(([, value]) => value)
    .map(([name, value]) => `${name}: ${value}`)
    .join("; ")
    .slice(0, MAX_FILTERS_LENGTH);
}

/** The chat's name in history, so a bill's chats can be found by its number. */
export function askJackTitle(label: string, question: string): string {
  const text = question.trim();
  const short = text.slice(0, TITLE_QUESTION_LENGTH) + (text.length > TITLE_QUESTION_LENGTH ? "..." : "");
  return label ? `${label}: ${short}` : short;
}

export function starterQuestions(page: AskJackPage | null): string[] {
  if (page?.item.kind === "bill") {
    return ["What does this bill do?", "Which laws does it change?", "Should we support or oppose it?"];
  }
  if (page?.item.kind === "bill_list" && page.item.visible_ids.length > 0) {
    return ["Summarize the bills on this page"];
  }
  return [];
}
