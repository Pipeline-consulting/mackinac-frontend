/**
 * PIP-1124: classify Bill Tracker search so bill-number shapes rank/filter
 * correctly and "R. Miller" style queries hit stored "First Last" sponsors.
 *
 * Bill identity is split in the DB (`bill_type` + digits-only `bill_number`).
 * Display is `HB 4103`. Classify prefixed/numeric queries before sponsor-initial
 * so "SB 40" is never read as initial S + "B 40".
 */

import type { BillType } from "@/data/bills";

export type ParsedBillSearch =
  | { kind: "exact_bill"; billType: BillType; billNumber: string }
  | { kind: "bill_number"; billNumber: string }
  | { kind: "sponsor_initial"; initial: string; lastName: string }
  | { kind: "keyword"; query: string };

/** Longer prefixes first so HCR/HJR/SCR/SJR win over HR/SR. */
const BILL_TYPE_RE =
  /^(HCR|SCR|HJR|SJR|HB|SB|HR|SR)[\s-]*([0-9]+[A-Za-z]?|[A-Za-z])$/i;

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
