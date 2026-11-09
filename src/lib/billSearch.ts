/**
 * PIP-1124: classify Bill Tracker search so bill-number shapes rank/filter
 * correctly and "R. Miller" style queries hit stored "First Last" sponsors.
 *
 * Bill identity is split in the DB (`bill_type` + digits-only `bill_number`).
 * Display is `HB 4103`. Classify prefixed/numeric queries before sponsor-initial
 * so "SB 40" is never read as initial S + "B 40".
 *
 * PIP-1375: a keyword of several words requires every word (AND). Each word
 * may match any of the five columns (OR). Word order does not matter.
 * "R. Miller" and "SB 40" are classified before this split.
 *
 * PIP-690: a bill type on its own ("SB") lists that type, not a keyword match.
 */

import type { BillType } from "@/data/bills";

export type ParsedBillSearch =
  | { kind: "bill_type"; billType: BillType }
  | { kind: "exact_bill"; billType: BillType; billNumber: string }
  | { kind: "bill_number"; billNumber: string }
  | { kind: "sponsor_initial"; initial: string; lastName: string }
  | { kind: "keyword"; query: string };

/** Longer prefixes first so HCR/HJR/SCR/SJR win over HR/SR. */
const BILL_TYPES = "HCR|SCR|HJR|SJR|HB|SB|HR|SR";
const BILL_TYPE_RE = new RegExp(`^(${BILL_TYPES})[\\s-]*([0-9]+[A-Za-z]?|[A-Za-z])$`, "i");
const BILL_TYPE_ONLY_RE = new RegExp(`^(${BILL_TYPES})$`, "i");

const BARE_NUMBER_RE = /^[0-9]+[A-Za-z]?$/;

/** "R. Miller" / "T Miller" / "A. St. Germaine" — first initial + rest. */
const SPONSOR_INITIAL_RE = /^([A-Za-z])\.?\s+(\S.*)$/;

export function escapeIlike(value: string): string {
  return value.replace(/[%_\\]/g, "\\$&");
}

/** Match stored `bill_number`: digits only, leading zeros stripped ("0759" → "759"). */
export function normalizeBillNumber(raw: string): string {
  const trimmed = raw.trim();
  const digits = trimmed.match(/^0*(\d+)$/);
  if (digits) return digits[1];

  const withLetter = trimmed.match(/^0*(\d+[A-Za-z])$/i);
  if (withLetter) return withLetter[1].toUpperCase();

  return trimmed.toUpperCase();
}

export function parseBillSearch(
  raw: string | undefined | null
): ParsedBillSearch | null {
  const query = raw?.trim() ?? "";
  if (!query) return null;

  const typeOnly = query.match(BILL_TYPE_ONLY_RE);
  if (typeOnly) return { kind: "bill_type", billType: typeOnly[1].toUpperCase() as BillType };

  const prefixed = query.match(BILL_TYPE_RE);
  if (prefixed) {
    return {
      kind: "exact_bill",
      billType: prefixed[1].toUpperCase() as BillType,
      billNumber: normalizeBillNumber(prefixed[2]),
    };
  }

  if (BARE_NUMBER_RE.test(query)) {
    return { kind: "bill_number", billNumber: normalizeBillNumber(query) };
  }

  const sponsor = query.match(SPONSOR_INITIAL_RE);
  if (sponsor) {
    const lastName = sponsor[2].trim();
    if (lastName) {
      return {
        kind: "sponsor_initial",
        initial: sponsor[1].toUpperCase(),
        lastName,
      };
    }
  }

  return { kind: "keyword", query };
}

/** Words in a keyword query. Empty pieces from extra spaces are dropped. */
export function keywordTerms(query: string): string[] {
  return query.trim().split(/\s+/).filter(Boolean);
}

/**
 * PostgREST splits an `or()` value on commas, dots, and parentheses.
 * Quote a pattern that contains those so the word stays one operand.
 */
function ilikeOperand(raw: string): string {
  const pattern = `%${escapeIlike(raw)}%`;
  if (!/[,.:()"]/.test(pattern)) return pattern;
  return `"${pattern.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
}

/** One word matched against any of the five columns a single-word search uses. */
export function keywordOrGroup(raw: string): string {
  const q = ilikeOperand(raw);
  return [
    `title.ilike.${q}`,
    `description.ilike.${q}`,
    `sponsor.ilike.${q}`,
    `bill_number.ilike.${q}`,
    `source_id.ilike.${q}`,
  ].join(",");
}

/**
 * Filter string for `.or()`. One word is the five-column group unchanged.
 * Several words become `and(or(word1), or(word2), ...)`.
 */
export function keywordSearchFilter(query: string): string {
  const groups = keywordTerms(query).map((term) => keywordOrGroup(term));
  if (groups.length <= 1) return groups[0] ?? keywordOrGroup(query);
  return `and(${groups.map((group) => `or(${group})`).join(",")})`;
}
