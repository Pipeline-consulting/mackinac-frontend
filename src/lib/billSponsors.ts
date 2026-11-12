/**
 * PIP-1522: find a lawmaker's bills. The feed filters on `bills.sponsor_sort`,
 * the primary sponsor trimmed ("Luke Meerman"), from the `sponsor` URL param.
 * A sponsor's name on a card or in bill detail is a link to that filter.
 */

import { trimSponsorName } from "../data/bills.ts";

export const SPONSOR_LABEL = "Sponsor";
export const ALL_SPONSORS_LABEL = "All Sponsors";

/** What the feed shows for a bill with no sponsor; not a lawmaker to link. */
const NO_SPONSOR = "—";

export interface BillSponsor {
  name: string;
  /** Bills this lawmaker sponsored in the listed session(s). */
  bills: number;
}

/** The `sponsor` URL param, trimmed as `bills.sponsor_sort` is, or "all" when absent or blank. */
export function parseSponsorParam(value: string | null): string {
  return trimSponsorName(value) ?? "all";
}

/** A real lawmaker's name, so it can be a link to their bills. */
export function isLinkableSponsor(name: string | null | undefined): name is string {
  const trimmed = name?.trim();
  return Boolean(trimmed) && trimmed !== NO_SPONSOR;
}

/**
 * The database's list (PIP-1522 function) as it comes: already in the feed's
 * Sponsor (A–Z) order, so the two never disagree. Anything that is not a
 * lawmaker is dropped.
 */
export function listedSponsors(rows: readonly BillSponsor[]): BillSponsor[] {
  return rows.filter((row) => isLinkableSponsor(row.name));
}

/** "32 bills", "1 bill". */
export function sponsorBillCount(bills: number): string {
  return `${bills.toLocaleString()} ${bills === 1 ? "bill" : "bills"}`;
}

/** Tooltip and accessible name for a sponsor link. */
export function sponsorLinkTitle(name: string): string {
  return `Show all bills by ${name}`;
}

/**
 * The feed filtered to a sponsor, for a link from outside the feed. The
 * bill's session is kept unless it is the feed's default.
 */
export function sponsorFeedHref(name: string, cycle: string | null, defaultCycle: string): string {
  const params = new URLSearchParams();
  if (cycle && cycle !== defaultCycle) params.set("cycle", cycle);
  params.set("sponsor", name);
  return `/feed?${params.toString()}`;
}
