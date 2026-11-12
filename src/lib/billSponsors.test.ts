import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  isLinkableSponsor,
  listedSponsors,
  parseSponsorParam,
  sponsorBillCount,
  sponsorFeedHref,
} from "./billSponsors.ts";
import { trimSponsorName } from "../data/bills.ts";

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

describe("sponsorBillCount", () => {
  it("says bill or bills", () => {
    assert.equal(sponsorBillCount(1), "1 bill");
    assert.equal(sponsorBillCount(1234), "1,234 bills");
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
