import type { AskJackPage } from "../types/askJack.ts";

/** The Research API refuses a list longer than this. */
export const MAX_VISIBLE_BILLS = 25;
const MAX_FILTERS_LENGTH = 600;
const TITLE_QUESTION_LENGTH = 50;
const DOCUMENT_LABEL_LENGTH = 60;
const MONGO_ID = /^[0-9a-f]{24}$/i;
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/** "Status: In committee; Priority: High", leaving out the filters that are off. */
export function filterSummary(filters: [name: string, value: string | false | null | undefined][]): string {
  return filters
    .filter(([, value]) => value)
    .map(([name, value]) => `${name}: ${value}`)
    .join("; ")
    .slice(0, MAX_FILTERS_LENGTH);
}

/** The documents of a Library list that the Research API can look up. */
export function libraryListIds(ids: string[]): string[] {
  return ids.filter((id) => MONGO_ID.test(id));
}

/** An open Library document, or `null` when its id is not one the Research API can look up. */
export function libraryDocPage(id: string, title: string): AskJackPage | null {
  if (!MONGO_ID.test(id) && !UUID.test(id)) return null;
  // Search results carry their score in the title.
  const name = title.replace(/\s*\(Score: [\d.]+\)$/, "").trim();
  const label = name.length > DOCUMENT_LABEL_LENGTH ? `${name.slice(0, DOCUMENT_LABEL_LENGTH).trimEnd()}...` : name;
  return { label: label || "this document", item: { kind: "library_doc", id } };
}

/** The chat's name in history, so a bill's chats can be found by its number. */
export function askJackTitle(label: string, question: string): string {
  const text = question.trim();
  const short = text.slice(0, TITLE_QUESTION_LENGTH) + (text.length > TITLE_QUESTION_LENGTH ? "..." : "");
  return label ? `${label}: ${short}` : short;
}

/** A project and the document open in it, for the project chat (PIP-1674). */
export function projectPage(
  project: { id: string; title: string },
  document: { id: string; title: string } | null,
  templateId: string | null
): AskJackPage {
  const name = `the project "${project.title || "Untitled"}"`;
  const label = document ? `"${document.title || "Untitled"}" in ${name}` : name;
  return {
    label: label.length > 160 ? `${label.slice(0, 160).trimEnd()}...` : label,
    item: { kind: "project", id: project.id, document_id: document?.id ?? null, template_id: templateId },
  };
}

export function starterQuestions(page: AskJackPage | null): string[] {
  if (page?.item.kind === "project") {
    return page.item.document_id
      ? ["Summarize this document", "What do my sources say that this document leaves out?"]
      : ["What is in this project?", "What has Mackinac written about this topic?"];
  }
  if (page?.item.kind === "bill") {
    return ["What does this bill do?", "Which laws does it change?", "Should we support or oppose it?"];
  }
  if (page?.item.kind === "bill_list" && page.item.visible_ids.length > 0) {
    return ["Summarize the bills on this page"];
  }
  if (page?.item.kind === "library_doc") {
    return ["What does this say in plain words?", "Who does it apply to?", "What has Mackinac written about this?"];
  }
  if (page?.item.kind === "library_list" && page.item.visible_ids.length > 0) {
    return ["Summarize the documents on this page"];
  }
  return [];
}
