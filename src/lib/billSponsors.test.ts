import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  isLinkableSponsor,
  listedSponsors,
  parseSponsorParam,
  sharedSponsorRoster,
  sponsorFeedHref,
  sponsorRosterLabel,
  sponsorRosterTitle,
  type SponsorRoster,
} from "./billSponsors.ts";
import { formatBillCount, trimSponsorName } from "../data/bills.ts";

describe("parseSponsorParam", () => {
  it("reads a name, and a missing or blank param as all", () => {
    assert.equal(parseSponsorParam("Luke Meerman"), "Luke Meerman");
    assert.equal(parseSponsorParam(null), "all");
    assert.equal(parseSponsorParam("  "), "all");
  });

  it("trims a name, as bills.sponsor_sort is trimmed", () => {
    assert.equal(parseSponsorParam(" Luke Meerman "), "Luke Meerman");
    assert.equal(parseSponsorParam("\tLuke Meerman\n"), "Luke Meerman");
  });

  it("trims only what the database trims, so the filter still matches", () => {
    // sponsor_sort keeps a no-break space; so must the app.
    assert.equal(parseSponsorParam("Smith\u00a0"), "Smith\u00a0");
    assert.equal(trimSponsorName("Smith\u00a0"), "Smith\u00a0");
    assert.equal(trimSponsorName(" \t\n"), null);
    assert.equal(trimSponsorName(null), null);
  });
});

describe("isLinkableSponsor", () => {
  it("links a name but not the feed's no-sponsor dash or a blank", () => {
    assert.equal(isLinkableSponsor("Luke Meerman"), true);
    assert.equal(isLinkableSponsor("—"), false);
    assert.equal(isLinkableSponsor(" "), false);
    assert.equal(isLinkableSponsor(null), false);
  });
});

describe("listedSponsors", () => {
  it("keeps the database's order (the feed's) and drops entries that are not lawmakers", () => {
    assert.deepEqual(
      listedSponsors([
        { name: "sam Singh", bills: 3 },
        { name: "", bills: 1 },
        { name: "Alicia St. Germaine", bills: 2 },
      ]).map((row) => row.name),
      ["sam Singh", "Alicia St. Germaine"]
    );
  });
});

describe("formatBillCount", () => {
  it("says bill or bills", () => {
    assert.equal(formatBillCount(1), "1 bill");
    assert.equal(formatBillCount(1234), "1,234 bills");
  });
});

describe("sponsorFeedHref", () => {
  it("links the feed to the sponsor, keeping a session other than the default", () => {
    assert.equal(sponsorFeedHref("Luke Meerman", "2025-2026", "2025-2026"), "/feed?sponsor=Luke+Meerman");
    assert.equal(
      sponsorFeedHref("Luke Meerman", "2023-2024", "2025-2026"),
      "/feed?cycle=2023-2024&sponsor=Luke+Meerman"
    );
  });
});

describe("sponsor roster label (PIP-1564)", () => {
  const slagh: SponsorRoster = {
    sponsorParty: "R",
    sponsorDistrict: 85,
    sponsorChamber: "house",
    sponsorHometown: "Hudsonville",
  };
  const unmatched: SponsorRoster = {
    sponsorParty: null,
    sponsorDistrict: null,
    sponsorChamber: null,
    sponsorHometown: null,
  };

  it("reads party-district in parentheses, then the hometown", () => {
    assert.equal(sponsorRosterLabel(slagh), "(R-85), Hudsonville");
    assert.equal(
      sponsorRosterLabel({ ...slagh, sponsorParty: "D", sponsorDistrict: 41, sponsorHometown: null }),
      "(D-41)"
    );
    assert.equal(sponsorRosterLabel({ ...slagh, sponsorHometown: "  " }), "(R-85)");
  });

  it("adds nothing for an unmatched or partial row", () => {
    assert.equal(sponsorRosterLabel(unmatched), null);
    assert.equal(sponsorRosterLabel(null), null);
    assert.equal(sponsorRosterLabel(undefined), null);
    assert.equal(sponsorRosterLabel({ ...slagh, sponsorDistrict: null }), null);
    assert.equal(sponsorRosterLabel({ ...slagh, sponsorParty: " " }), null);
    // Hometown alone is not a match.
    assert.equal(sponsorRosterLabel({ ...unmatched, sponsorHometown: "Hudsonville" }), null);
  });

  it("spells the label out for the tooltip", () => {
    assert.equal(sponsorRosterTitle(slagh), "Republican, House District 85, Hudsonville");
    assert.equal(
      sponsorRosterTitle({ ...slagh, sponsorParty: "D", sponsorChamber: "senate", sponsorHometown: null }),
      "Democratic, Senate District 85"
    );
    assert.equal(sponsorRosterTitle(unmatched), null);
  });

  it("heads a sponsor group only when every bill has the same seat", () => {
    assert.equal(sharedSponsorRoster([slagh, { ...slagh }]), slagh);
    assert.equal(sharedSponsorRoster([]), null);
    assert.equal(sharedSponsorRoster([unmatched]), null);
    // A bill from a session with no roster: the heading would be wrong for it.
    assert.equal(sharedSponsorRoster([slagh, unmatched]), null);
    assert.equal(sharedSponsorRoster([unmatched, slagh]), null);
    assert.equal(sharedSponsorRoster([slagh, { ...slagh, sponsorDistrict: 86 }]), null);
    // Same label "(R-85), Hudsonville", different chamber.
    assert.equal(sharedSponsorRoster([slagh, { ...slagh, sponsorChamber: "senate" }]), null);
  });
});
