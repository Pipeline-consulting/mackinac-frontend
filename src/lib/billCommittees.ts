/**
 * PIP-1535: find a committee's bills. The feed filters `bills.committee` from
 * the `committee` URL param, ignoring case, so "Transportation and
 * Infrastructure" and "Transportation And Infrastructure" are one committee.
 * Stored names are not changed.
 */

import { escapeIlike } from "./billSearch.ts";
import { byName } from "./wordSearch.ts";

export const COMMITTEE_LABEL = "Committee";
export const ALL_COMMITTEES_LABEL = "All Committees";

/** The `committee` param for bills with no committee. No stored name is "none". */
export const NO_COMMITTEE = "none";
export const NO_COMMITTEE_LABEL = "No committee";

export interface BillCommittee {
  /** The name as the database sorts it first among its spellings (`firstSpelling`). */
  name: string;
  /** Bills referred to it in the listed session(s), whatever the capitalization. */
  bills: number;
}

export interface BillCommitteeList {
  /** A–Z, one entry per committee. */
  committees: BillCommittee[];
  /** Bills with no committee. */
  noCommittee: number;
}

/** One committee whatever its capitalization, as the filter matches it. */
export function committeeKey(name: string): string {
  return name.toLowerCase();
}

/**
 * Every character JavaScript's `trim()` removes, written so that both a
 * JavaScript RegExp and a Postgres regex read it the same way (tested against
 * `trim()` for every 16-bit character).
 */
const TRIMMED = "\\t\\n\\v\\f\\r \\u00a0\\u1680\\u2000-\\u200a\\u2028\\u2029\\u202f\\u205f\\u3000\\ufeff";

/** A name with nothing left once trimmed, for the database (`match`). */
export const BLANK_COMMITTEE_PATTERN = `^[${TRIMMED}]*$`;

/**
 * Nothing left once trimmed: no committee, though not NULL. None is stored
 * today; if one ever is, the No committee filter, its count, the list and the
 * sort all treat it as no committee, as a card already shows it ("—").
 */
export function isBlankCommittee(name: string): boolean {
  return name.trim() === "";
}

/**
 * PostgREST `or` filter for No committee: NULL, or blank as `isBlankCommittee`
 * reads it. PostgREST ANDs it with the search box's own `or`.
 */
export const NO_COMMITTEE_FILTER = `committee.is.null,committee.match.${BLANK_COMMITTEE_PATTERN}`;

/**
 * The `committee` URL param, or "all" when absent or blank. Not trimmed: the
 * filter matches the stored name, so a name stored with a space keeps it.
 */
export function parseCommitteeParam(value: string | null): string {
  return value?.trim() ? value : "all";
}

/** How the feed query narrows to the `committee` param, or null for all committees. */
export type CommitteeMatch = { kind: "none" } | { kind: "ilike"; pattern: string };

export function committeeMatch(value: string): CommitteeMatch | null {
  if (value === "all") return null;
  if (value === NO_COMMITTEE) return { kind: "none" };
  // PostgREST reads every `*` in an ilike value as `%` and cannot escape it,
  // so a `*` (only in OCR'd 1990s names) becomes `_`, one character: still
  // any capitalization, and only a name equal but for that one character
  // would also match.
  return { kind: "ilike", pattern: escapeIlike(value).replace(/\*/g, "_") };
}

// The database's collation (ICU en-US): between spellings that differ only
// in case, lowercase sorts first.
const DATABASE_ORDER = new Intl.Collator("en-US");

/**
 * Of a committee's spellings, the one the database sorts first. The Committee
 * sort sends that spelling's bills first, so the list and the sort's heading
 * name a committee the same way, and the heading does not change as pages load.
 */
export function firstSpelling(spellings: Iterable<string>): string {
  let first: string | null = null;
  for (const spelling of spellings) {
    if (first === null || DATABASE_ORDER.compare(spelling, first) < 0) first = spelling;
  }
  return first ?? "";
}

/**
 * Each bill's stored committee (blank ones left out) as the filter's list:
 * capitalization-only variants counted as one committee, A–Z.
 */
export function listedCommittees(names: readonly string[]): BillCommittee[] {
  const byKey = new Map<string, Map<string, number>>();
  for (const name of names) {
    if (isBlankCommittee(name)) continue;
    const key = committeeKey(name);
    let counts = byKey.get(key);
    if (!counts) byKey.set(key, (counts = new Map()));
    counts.set(name, (counts.get(name) ?? 0) + 1);
  }
  return [...byKey.values()]
    .map((counts) => ({
      name: firstSpelling(counts.keys()),
      bills: [...counts.values()].reduce((sum, count) => sum + count, 0),
    }))
    .sort((a, b) => byName(a.name, b.name));
}

/** The listed name for a param in any capitalization, or the param as it is. */
export function listedCommitteeName(value: string, committees: readonly BillCommittee[] | undefined): string {
  if (value === "all" || value === NO_COMMITTEE) return value;
  const key = committeeKey(value);
  return committees?.find((committee) => committeeKey(committee.name) === key)?.name ?? value;
}

/**
 * The rows after a first page of `size` (the server's row cap) when `total`
 * match, so the rest can be read at once.
 */
export function remainingPageRanges(total: number, size: number): { from: number; to: number }[] {
  if (size <= 0) return [];
  const ranges: { from: number; to: number }[] = [];
  for (let from = size; from < total; from += size) {
    ranges.push({ from, to: Math.min(from + size, total) - 1 });
  }
  return ranges;
}

export interface CommitteeGroup<T> {
  /** `committeeKey` of the name, or "" for no committee. */
  key: string;
  /** The heading: the group's first bill's spelling (`firstSpelling`), or null for no committee. */
  name: string | null;
  bills: T[];
}

/**
 * The feed's Committee (A–Z) sort, headed by committee in the database's
 * order, with bills that have none (NULL or blank) last under one heading:
 * the feed reads them after every named committee (`useBills`). The database
 * sends one spelling's bills, newest first, then the next spelling's; both go
 * under one heading, in that order, so loading more pages only ever adds
 * bills below the ones already shown.
 */
export function groupByCommittee<T extends { committeeName: string | null }>(
  bills: readonly T[]
): CommitteeGroup<T>[] {
  const groups = new Map<string, CommitteeGroup<T>>();
  const none: T[] = [];
  for (const bill of bills) {
    if (bill.committeeName === null || isBlankCommittee(bill.committeeName)) {
      none.push(bill);
      continue;
    }
    const key = committeeKey(bill.committeeName);
    let group = groups.get(key);
    if (!group) groups.set(key, (group = { key, name: bill.committeeName, bills: [] }));
    group.bills.push(bill);
  }
  const out = [...groups.values()];
  if (none.length > 0) out.push({ key: "", name: null, bills: none });
  return out;
}
