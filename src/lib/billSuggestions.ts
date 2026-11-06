/**
 * PIP-690: what the Bill Tracker search box suggests while typing, in rank
 * order. Each tier is one small query, and the results are merged in tier
 * order up to BILL_SUGGESTION_LIMIT bills.
 *
 * A bill number comes first: the bill itself, then longer numbers that start
 * with what was typed ("SB 1" gives SB 1, then SB 10–19, then SB 100–199). A
 * bare number ("4001") then also lists bills that mention it, as the feed's
 * number search does. A bill type alone ("SB") lists that type from SB 1 up.
 * A keyword lists bills whose title has every word, then the feed's wider
 * keyword match (description, sponsor, number, source id). "R. Miller" is a
 * sponsor search, as in the feed, and one-letter words are left out. The query
 * is read by the feed's own parseBillSearch.
 */

import type { BillType } from "@/data/bills";
import { keywordTerms, parseBillSearch } from "./billSearch.ts";

export const BILL_SUGGESTION_LIMIT = 10;
export const BILL_SUGGESTION_DEBOUNCE_MS = 300;
/** Michigan bill numbers run to four digits (HB 4001–6999); one more for headroom. */
const MAX_BILL_NUMBER_DIGITS = 5;

/** A one-letter word would match almost every title, so it is left out. A digit stays ("Section 2"). */
function isSearchableWord(word: string): boolean {
  return word.length >= 2 || /\d/.test(word);
}

export type BillSuggestionTier =
  /** `pattern` is the number itself, or a LIKE pattern ("1_", "1__") for longer numbers. */
  | { kind: "number"; billType: BillType | null; pattern: string; exact: boolean }
  | { kind: "sponsor"; initial: string; lastName: string }
  | { kind: "title"; terms: string[] }
  | { kind: "keyword"; query: string };

/** The bill fields a suggestion shows. */
export interface BillSuggestion {
  id: string;
  bill_type: BillType;
  bill_number: string;
  legislative_cycle: string;
  title: string | null;
  description: string | null;
}

function numberTiers(billType: BillType | null, billNumber: string): BillSuggestionTier[] {
  const tiers: BillSuggestionTier[] = [];
  if (billNumber) tiers.push({ kind: "number", billType, pattern: billNumber, exact: true });
  // "4A" is a whole number; only digits can be the start of a longer one.
  if (!/^\d*$/.test(billNumber)) return tiers;
  for (let length = billNumber.length + 1; length <= MAX_BILL_NUMBER_DIGITS; length++) {
    tiers.push({
      kind: "number",
      billType,
      pattern: billNumber.padEnd(length, "_"),
      exact: false,
    });
  }
  return tiers;
}

/** The queries to run for `raw`, best first. Empty when there is nothing to suggest. */
export function planBillSuggestions(raw: string | null | undefined): BillSuggestionTier[] {
  const parsed = parseBillSearch(raw);
  if (!parsed) return [];
  if (parsed.kind === "bill_type") return numberTiers(parsed.billType, "");
  if (parsed.kind === "exact_bill") return numberTiers(parsed.billType, parsed.billNumber);
  if (parsed.kind === "bill_number") {
    return [...numberTiers(null, parsed.billNumber), { kind: "keyword", query: parsed.billNumber }];
  }
  if (parsed.kind === "sponsor_initial") {
    return [{ kind: "sponsor", initial: parsed.initial, lastName: parsed.lastName }];
  }
  const terms = keywordTerms(parsed.query).filter(isSearchableWord);
  if (!terms.length) return [];
  return [
    { kind: "title", terms },
    { kind: "keyword", query: terms.join(" ") },
  ];
}

/** Tier results in order, each bill once, at most `limit`. */
export function mergeSuggestions(
  tiers: readonly (readonly BillSuggestion[])[],
  limit = BILL_SUGGESTION_LIMIT
): BillSuggestion[] {
  const seen = new Set<string>();
  const merged: BillSuggestion[] = [];
  for (const rows of tiers) {
    for (const row of rows) {
      if (seen.has(row.id)) continue;
      seen.add(row.id);
      merged.push(row);
      if (merged.length >= limit) return merged;
    }
  }
  return merged;
}
