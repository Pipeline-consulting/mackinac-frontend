import { trimSponsorName, type DbBill, type DbSponsorLegislator } from "../data/bills.ts";

/**
 * The feed's sponsor party, district and hometown (PIP-1560), joined in the
 * browser for one page of bills.
 *
 * The feed does not embed `sponsor_legislator()`: PostgREST would run it for
 * every matching bill, not just the page, which pushed "All sessions" toward
 * the 8 s statement timeout. Instead, after a page loads, one request reads
 * `legislator_sponsor_names` for that page's sessions and sponsor spellings
 * (at most a page's worth of rows, found by primary key), and this module
 * matches them to the bills. The bill detail still embeds the function.
 */

/** A `legislator_sponsor_names` row with its member, as the lookup selects it. */
export interface SponsorNameRow {
  legislative_cycle: string;
  chamber: string;
  sponsor_name: string;
  legislators: DbSponsorLegislator | DbSponsorLegislator[] | null;
}

export const SPONSOR_NAME_SELECT =
  "legislative_cycle, chamber, sponsor_name, legislators(chamber, district, party, hometown)";

/** Same rule as `sponsor_legislator()`: H… bills are the House, S… the Senate. */
export function rosterChamber(billType: string): "house" | "senate" | null {
  const prefix = billType.trim().toUpperCase().charAt(0);
  if (prefix === "H") return "house";
  if (prefix === "S") return "senate";
  return null;
}

/** The sessions and sponsor spellings to look up for a page (empty: no request). */
export function sponsorLookupKeys(rows: DbBill[]): { cycles: string[]; names: string[] } {
  const cycles = new Set<string>();
  const names = new Set<string>();
  for (const row of rows) {
    const name = trimSponsorName(row.sponsor);
    if (!name || !rosterChamber(row.bill_type)) continue;
    cycles.add(row.legislative_cycle);
    names.add(name);
  }
  return { cycles: [...cycles].sort(), names: [...names].sort() };
}

/**
 * Sets `sponsor_legislator` on each bill: the member for its session, chamber
 * and sponsor spelling, or null when there is none. Returns new row objects.
 */
export function applySponsorLegislators(rows: DbBill[], nameRows: SponsorNameRow[]): DbBill[] {
  const byKey = new Map<string, DbSponsorLegislator>();
  for (const r of nameRows) {
    const member = Array.isArray(r.legislators) ? r.legislators[0] : r.legislators;
    if (member) byKey.set(`${r.legislative_cycle}\u0000${r.chamber}\u0000${r.sponsor_name}`, member);
  }
  return rows.map((row) => {
    const name = trimSponsorName(row.sponsor);
    const chamber = rosterChamber(row.bill_type);
    const member =
      name && chamber ? byKey.get(`${row.legislative_cycle}\u0000${chamber}\u0000${name}`) : undefined;
    return { ...row, sponsor_legislator: member ?? null };
  });
}
