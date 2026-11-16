import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { mapDbBillToFeedBill, type DbBill } from "./bills.ts";

const base: DbBill = {
  id: "b1",
  bill_type: "HB",
  bill_number: "4410",
  legislative_cycle: "2025-2026",
  title: "Title",
  description: null,
  sponsor: " Bradley Slagh ",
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
};

const slagh = {
  chamber: "house" as const,
  district: 85,
  party: "R",
  hometown: "Hudsonville",
  name: "Bradley Slagh",
};

describe("mapDbBillToFeedBill sponsor roster fields (PIP-1560)", () => {
  it("maps a matched sponsor and keeps the sponsor text", () => {
    const bill = mapDbBillToFeedBill({ ...base, sponsor_legislator: slagh });
    assert.equal(bill.sponsor, "Bradley Slagh");
    assert.equal(bill.sponsorName, "Bradley Slagh");
    assert.equal(bill.sponsorParty, "R");
    assert.equal(bill.sponsorDistrict, 85);
    assert.equal(bill.sponsorChamber, "house");
    assert.equal(bill.sponsorHometown, "Hudsonville");
  });

  it("accepts the embed as a one-row array", () => {
    const bill = mapDbBillToFeedBill({ ...base, sponsor_legislator: [slagh] });
    assert.equal(bill.sponsorDistrict, 85);
  });

  it("leaves every field null when unmatched, absent, or blank hometown", () => {
    for (const sponsor_legislator of [null, undefined, []]) {
      const bill = mapDbBillToFeedBill({ ...base, sponsor_legislator });
      assert.equal(bill.sponsor, "Bradley Slagh");
      assert.equal(bill.sponsorParty, null);
      assert.equal(bill.sponsorDistrict, null);
      assert.equal(bill.sponsorChamber, null);
      assert.equal(bill.sponsorHometown, null);
    }
    const noHometown = mapDbBillToFeedBill({
      ...base,
      sponsor_legislator: { ...slagh, hometown: "  " },
    });
    assert.equal(noHometown.sponsorHometown, null);
  });
});
