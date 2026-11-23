import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { DbBill } from "../data/bills.ts";
import {
  applySponsorLegislators,
  rosterChamber,
  sponsorLookupKeys,
  type SponsorNameRow,
} from "./sponsorLegislators.ts";

function bill(over: Partial<DbBill>): DbBill {
  return {
    id: "b",
    bill_type: "HB",
    bill_number: "4410",
    legislative_cycle: "2025-2026",
    title: null,
    description: null,
    sponsor: "Bradley Slagh",
    co_sponsors: [],
    committee: null,
    status: null,
    status_raw: null,
    last_action: null,
    last_action_at: null,
    introduced_date: null,
    full_text_url: null,
    impact_areas: [],
    mcl_refs: [],
    summaries: null,
    source_id: "2025-HB-4410",
    source_url: null,
    content_hash: null,
    scraped_at: null,
    created_at: "2026-01-01",
    updated_at: "2026-01-01",
    ...over,
  };
}

const slagh = { chamber: "house" as const, district: 85, party: "R", hometown: "Zeeland" };
const mcbroom = { chamber: "senate" as const, district: 38, party: "R", hometown: "Vulcan" };
const nameRows: SponsorNameRow[] = [
  { legislative_cycle: "2025-2026", chamber: "house", sponsor_name: "Bradley Slagh", legislators: slagh },
  { legislative_cycle: "2025-2026", chamber: "senate", sponsor_name: "Edward W. McBroom", legislators: [mcbroom] },
];

describe("rosterChamber", () => {
  it("follows the bill type prefix, like sponsor_legislator()", () => {
    for (const t of ["HB", "HR", "HCR", "HJR"]) assert.equal(rosterChamber(t), "house");
    for (const t of ["SB", "SR", "SCR", "SJR"]) assert.equal(rosterChamber(t), "senate");
    assert.equal(rosterChamber(""), null);
  });
});

describe("sponsorLookupKeys", () => {
  it("asks only for the page's sessions and trimmed sponsor spellings", () => {
    const keys = sponsorLookupKeys([
      bill({ sponsor: " Bradley Slagh\n" }),
      bill({ id: "2", legislative_cycle: "2023-2024", sponsor: "Bradley Slagh" }),
      bill({ id: "3", bill_type: "SB", sponsor: "Edward W. McBroom" }),
      bill({ id: "4", sponsor: "  " }),
      bill({ id: "5", sponsor: null }),
    ]);
    assert.deepEqual(keys, {
      cycles: ["2023-2024", "2025-2026"],
      names: ["Bradley Slagh", "Edward W. McBroom"],
    });
  });

  it("is empty for a page with no sponsors, so no request is sent", () => {
    assert.deepEqual(sponsorLookupKeys([bill({ sponsor: null })]), { cycles: [], names: [] });
  });
});

describe("applySponsorLegislators", () => {
  it("matches on session, the bill's chamber and the trimmed spelling", () => {
    const [house, senate] = applySponsorLegislators(
      [bill({ sponsor: " Bradley Slagh " }), bill({ id: "2", bill_type: "SB", sponsor: "Edward W. McBroom" })],
      nameRows
    );
    assert.deepEqual(house.sponsor_legislator, slagh);
    assert.deepEqual(senate.sponsor_legislator, mcbroom);
    assert.equal(house.sponsor, " Bradley Slagh ");
  });

  it("is null for another session, the other chamber, or an unknown name", () => {
    const rows = applySponsorLegislators(
      [
        bill({ legislative_cycle: "2023-2024" }),
        bill({ id: "2", bill_type: "HB", sponsor: "Edward W. McBroom" }),
        bill({ id: "3", sponsor: "Somebody Else" }),
        bill({ id: "4", sponsor: null }),
      ],
      nameRows
    );
    assert.deepEqual(
      rows.map((r) => r.sponsor_legislator),
      [null, null, null, null]
    );
  });

  it("leaves every bill unmatched when the lookup returned nothing", () => {
    const [row] = applySponsorLegislators([bill({})], []);
    assert.equal(row.sponsor_legislator, null);
  });
});
