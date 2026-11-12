import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  isLinkableSponsor,
  parseSponsorParam,
  sortSponsors,
  sponsorBillCount,
  sponsorFeedHref,
} from "./billSponsors.ts";

describe("parseSponsorParam", () => {
  it("reads a name, and a missing or blank param as all", () => {
    assert.equal(parseSponsorParam("Luke Meerman"), "Luke Meerman");
    assert.equal(parseSponsorParam(null), "all");
    assert.equal(parseSponsorParam("  "), "all");
  });

  it("keeps a name exactly as given, so the exact match still finds its bills", () => {
    assert.equal(parseSponsorParam("Luke Meerman "), "Luke Meerman ");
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

describe("sortSponsors", () => {
  it("sorts by name ignoring case and drops entries that are not lawmakers", () => {
    assert.deepEqual(
      sortSponsors([
        { name: "sam Singh", bills: 3 },
        { name: "Alicia St. Germaine", bills: 2 },
        { name: "", bills: 1 },
      ]).map((row) => row.name),
      ["Alicia St. Germaine", "sam Singh"]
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
