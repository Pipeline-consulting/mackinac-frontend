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
  /** The name as most of its bills store it. */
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

/** The `committee` URL param, or "all" when absent or blank. */
export function parseCommitteeParam(value: string | null): string {
  return value?.trim() || "all";
}

/** How the feed query narrows to the `committee` param, or null for all committees. */
export type CommitteeMatch =
  | { kind: "none" }
  | { kind: "ilike"; pattern: string }
  | { kind: "eq"; value: string };

export function committeeMatch(value: string): CommitteeMatch | null {
  if (value === "all") return null;
  if (value === NO_COMMITTEE) return { kind: "none" };
  // PostgREST reads every `*` in an ilike value as a wildcard and cannot
  // escape it. Only OCR'd 1990s rows have one, so those match exactly instead.
  if (value.includes("*")) return { kind: "eq", value };
  return { kind: "ilike", pattern: escapeIlike(value) };
}

/** The name most of a committee's bills use; on a tie, the first A–Z. */
function preferredName(counts: Map<string, number>): string {
  let best = "";
  let bestCount = -1;
  for (const [name, count] of counts) {
    if (count > bestCount || (count === bestCount && name < best)) {
      best = name;
      bestCount = count;
    }
  }
  return best;
}

/**
 * Each bill's stored committee (blank ones left out) as the filter's list:
 * capitalization-only variants counted as one committee, A–Z.
 */
export function listedCommittees(names: readonly string[]): BillCommittee[] {
  const byKey = new Map<string, Map<string, number>>();
  for (const name of names) {
    if (!name.trim()) continue;
    const key = committeeKey(name);
    let counts = byKey.get(key);
    if (!counts) byKey.set(key, (counts = new Map()));
    counts.set(name, (counts.get(name) ?? 0) + 1);
  }
  return [...byKey.values()]
    .map((counts) => ({
      name: preferredName(counts),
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
  /** `committeeKey` of the name, or "" for bills with no committee. */
  key: string;
  /** The heading: the name most of the group's bills use, or null for no committee. */
  name: string | null;
  bills: T[];
}

function newestFirst(a: string | null, b: string | null): number {
  if (a === b) return 0;
  if (a === null) return 1;
  if (b === null) return -1;
  return Date.parse(b) - Date.parse(a);
}

/**
 * The feed's Committee (A–Z) sort, headed by committee in the database's
 * order, with bills that have none last. The database orders case variants
 * one after the other, so each group holds both and puts them back in
 * newest-first order.
 */
export function groupByCommittee<T extends { committeeName: string | null; lastActionAt: string | null }>(
  bills: readonly T[]
): CommitteeGroup<T>[] {
  const groups = new Map<string, { counts: Map<string, number>; bills: T[] }>();
  const none: T[] = [];
  for (const bill of bills) {
    if (!bill.committeeName) {
      none.push(bill);
      continue;
    }
    const key = committeeKey(bill.committeeName);
    let group = groups.get(key);
    if (!group) groups.set(key, (group = { counts: new Map(), bills: [] }));
    group.counts.set(bill.committeeName, (group.counts.get(bill.committeeName) ?? 0) + 1);
    group.bills.push(bill);
  }
  const out: CommitteeGroup<T>[] = [...groups].map(([key, group]) => ({
    key,
    name: preferredName(group.counts),
    bills:
      group.counts.size > 1
        ? [...group.bills].sort((a, b) => newestFirst(a.lastActionAt, b.lastActionAt))
        : group.bills,
  }));
  if (none.length > 0) out.push({ key: "", name: null, bills: none });
  return out;
}
