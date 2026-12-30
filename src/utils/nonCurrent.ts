/**
 * Which laws and bills are not current, so every screen can mark them the same
 * way (PIP-1641): Michael Van Beek read an old bill and could have taken it for
 * a current one.
 *
 * Three kinds, each from a signal the data already carries:
 * - a historical session law, as enacted (source "Michigan Historical Session
 *   Laws"; the backend sends its own disclaimer);
 * - a repealed Compiled Laws section (its title is "Repealed. <act>");
 * - a bill from a session that ended: one that started before
 *   DEFAULT_LEGISLATIVE_CYCLE. A later session is not "past", even before that
 *   constant is moved on.
 *
 * Administrative Code rules have no signal of their own: the code stores only
 * rules in force, and a rescinded rule is a gap in its range, not a record. A
 * record the backend flags `is_repealed` is marked, whatever its source.
 *
 * Tested with node:test, so this file only imports dependency-free modules.
 */
import { DEFAULT_LEGISLATIVE_CYCLE, formatCycleLabel } from "../data/bills.ts";

export const SESSION_LAWS_SOURCE = "Michigan Historical Session Laws";
export const BILLS_SOURCE = "Michigan Legislature Bills";
export const MCL_SOURCE = "Michigan Compiled Laws";
const MAC_SOURCE = "Michigan Administrative Code";
const SESSION_LAW_DOCUMENT_TYPE = "historical_session_law";

/** The same words as `HISTORICAL_DISCLAIMER` in the backend's session_law_corpus.py, used when a record has none. */
export const SESSION_LAW_NOTICE =
  "Historical session law as enacted; it may since have been amended or repealed. " +
  "Not current law — for current law, check the MCL.";

export type NonCurrentKind = "historical-law" | "repealed" | "past-session";

export interface NonCurrent {
  kind: NonCurrentKind;
  /** The marker's short name: "Historical law", "Repealed", "Past session". */
  label: string;
  /** The sentence that says what is not current about it. */
  notice: string;
  /** What a badge adds to its label, such as a session "2023–2024". */
  detail?: string;
}

export interface NonCurrentItem {
  source?: string | null;
  documentType?: string | null;
  title?: string | null;
  /** The backend's flag for a repealed section or rule, when a record has one. */
  isRepealed?: boolean | null;
  /** The notice the backend sent with a historical record. */
  disclaimer?: string | null;
  /** A bill's session, such as "2023-2024". */
  legislativeCycle?: string | null;
}

/**
 * A repeal stub: "380.1341 Repealed. 1995, Act 289", "MCL 750.40 Repealed. 2023, Act 12…",
 * "206.1 Repealed. 1995 PA 289", "380.5 Repealed by Act 289 of 1995", a range
 * "10.31-10.33 Repealed. 1995, Act 289", or, in a chapter list, "Repealed. 1995, Act 289".
 * What makes it a stub is an act citation: a year followed by punctuation, "Act", "PA",
 * "Eff." or the end, or "by Act <number> of <year>". "Repealed acts; effect." and
 * "Repealed 1990 legislation; saving clause." are current catchlines.
 */
const SECTION_NUMBER = String.raw`(?:MCL\s+)?\d+\.\d+[a-z]*(?:\s*-\s*\d+\.\d+[a-z]*)?`;
const YEAR = String.raw`(?:1[89]|20)\d{2}`;
const REPEALED_TITLE = new RegExp(
  String.raw`^(?:${SECTION_NUMBER}\s+)?Repealed[.,:]?\s+(?:` +
    String.raw`(?:by\s+)?${YEAR}(?=\s*(?:[.,;:]|Act\b|P\.?\s?A\b|Eff\b|$))` +
    String.raw`|by\s+(?:Public\s+)?Act\s+\d+\s+of\s+${YEAR}\b)`,
  "i"
);
/** A bill source's title carries its session: "SB 731 (2023-2024), Introduced: …". */
const CYCLE_IN_TITLE = /\((\d{4}-\d{4})\)/;
const CYCLE = /^(\d{4})-\d{4}$/;

/**
 * A bill from a session that has ended: one that started before the current
 * session. The current session, a later one, and a value that is not a session
 * ("", "all") are no marker.
 */
export function nonCurrentBill(cycle: string | null | undefined): NonCurrent | null {
  const session = (cycle ?? "").trim();
  const start = CYCLE.exec(session)?.[1];
  const currentStart = CYCLE.exec(DEFAULT_LEGISLATIVE_CYCLE)?.[1];
  if (!start || !currentStart || Number(start) >= Number(currentStart)) return null;
  const shown = formatCycleLabel(session);
  return {
    kind: "past-session",
    label: "Past session",
    detail: shown,
    notice: `This bill is from the ${shown} legislative session, which has ended. It is not a current bill.`,
  };
}

/** The marker for a document, a chat source or a list row, or null when it is current (or cannot be told). */
export function nonCurrentOf(item: NonCurrentItem | null | undefined): NonCurrent | null {
  if (!item) return null;
  const source = (item.source ?? "").trim();
  const title = (item.title ?? "").trim();

  if (source === SESSION_LAWS_SOURCE || item.documentType === SESSION_LAW_DOCUMENT_TYPE) {
    return { kind: "historical-law", label: "Historical law", notice: item.disclaimer?.trim() || SESSION_LAW_NOTICE };
  }
  if (item.isRepealed === true || (source === MCL_SOURCE && REPEALED_TITLE.test(title))) {
    const noun = source === MAC_SOURCE ? "rule" : "section";
    return { kind: "repealed", label: "Repealed", notice: `This ${noun} has been repealed. It is not current law.` };
  }
  if (source === BILLS_SOURCE) {
    return nonCurrentBill(item.legislativeCycle || CYCLE_IN_TITLE.exec(title)?.[1]);
  }
  return null;
}
