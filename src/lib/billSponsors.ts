/**
 * PIP-1522: find a lawmaker's bills. The feed filters on `bills.sponsor_sort`,
 * the primary sponsor trimmed ("Luke Meerman"), from the `sponsor` URL param.
 * A sponsor's name on a card or in bill detail is a link to that filter.
 */

import { trimSponsorName, type FeedBill } from "../data/bills.ts";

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

/** Tooltip and accessible name for a sponsor link. */
export function sponsorLinkTitle(name: string): string {
  return `Show all bills by ${name}`;
}

/**
 * PIP-1564: the primary sponsor's roster fields (PIP-1560), each null when
 * the sponsor has no roster match. A `FeedBill` is one.
 */
export interface SponsorRoster {
  sponsorParty: string | null;
  sponsorDistrict: number | null;
  sponsorChamber: "house" | "senate" | null;
  sponsorHometown: string | null;
}

const PARTY_NAMES: Record<string, string> = {
  R: "Republican",
  D: "Democratic",
  I: "Independent",
};

const CHAMBER_NAMES = { house: "House", senate: "Senate" } as const;

/** A matched roster (party and district both set), or null. */
function matchedRoster(roster: SponsorRoster | null | undefined) {
  const party = roster?.sponsorParty?.trim();
  const district = roster?.sponsorDistrict;
  if (!party || district == null) return null;
  return {
    party,
    district,
    chamber: roster?.sponsorChamber ?? null,
    hometown: roster?.sponsorHometown?.trim() || null,
  };
}

/**
 * What follows the sponsor's name, MichiganVotes style: "(R-85), Zeeland",
 * or "(R-85)" with no hometown. Null when unmatched, so the name shows alone.
 */
export function sponsorRosterLabel(roster: SponsorRoster | null | undefined): string | null {
  const matched = matchedRoster(roster);
  if (!matched) return null;
  const seat = `(${matched.party}-${matched.district})`;
  return matched.hometown ? `${seat}, ${matched.hometown}` : seat;
}

/**
 * The label spelled out, for its tooltip and for screen readers:
 * "Republican, House District 85, Zeeland".
 */
export function sponsorRosterTitle(roster: SponsorRoster | null | undefined): string | null {
  const matched = matchedRoster(roster);
  if (!matched) return null;
  const chamber = matched.chamber ? `${CHAMBER_NAMES[matched.chamber]} ` : "";
  return [
    PARTY_NAMES[matched.party] ?? matched.party,
    `${chamber}District ${matched.district}`,
    matched.hometown,
  ]
    .filter(Boolean)
    .join(", ");
}

/** A bill under a sponsor heading: its roster, session and chamber. */
export type SponsorGroupBill = SponsorRoster & Pick<FeedBill, "legislativeCycle" | "chamber">;

/**
 * The roster for one lawmaker's heading over several bills: only when they
 * are all from one session and chamber (a name has one roster row in each) and
 * no two matched bills differ in seat, so the heading never states a seat that
 * is wrong for one of them. An unmatched bill is then one whose page's roster
 * lookup failed, and does not take the label away.
 */
export function sharedSponsorRoster<T extends SponsorGroupBill>(bills: readonly T[]): T | null {
  const [first] = bills;
  if (
    !bills.every(
      (bill) => bill.legislativeCycle === first.legislativeCycle && bill.chamber === first.chamber
    )
  ) {
    return null;
  }
  const matched = bills.find((bill) => matchedRoster(bill));
  const seat = matchedRoster(matched);
  if (!matched || !seat) return null;
  const sameSeat = bills.every((bill) => {
    const other = matchedRoster(bill);
    return (
      !other ||
      (other.party === seat.party &&
        other.district === seat.district &&
        other.chamber === seat.chamber &&
        other.hometown === seat.hometown)
    );
  });
  return sameSeat ? matched : null;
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
