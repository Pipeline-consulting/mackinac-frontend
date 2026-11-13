import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  FEED_FILTER_KEYS,
  FEED_SIDEBAR_KEYS,
  FEED_TOOLBAR_KEYS,
  applyFeedQuery,
  canonicalFeedQuery,
} from "./billFeedQuery.ts";

describe("feed key groups", () => {
  it("puts Official Category in the filter pane's group, not the toolbar's (PIP-1524)", () => {
    assert.ok((FEED_SIDEBAR_KEYS as readonly string[]).includes("impact"));
    assert.ok(!(FEED_TOOLBAR_KEYS as readonly string[]).includes("impact"));
  });

  it("puts Sponsor in the toolbar's group, next to Saved views (PIP-1522)", () => {
    assert.ok((FEED_TOOLBAR_KEYS as readonly string[]).includes("sponsor"));
    assert.ok(!(FEED_SIDEBAR_KEYS as readonly string[]).includes("sponsor"));
    assert.ok((FEED_FILTER_KEYS as readonly string[]).includes("sponsor"));
  });

  it("puts Committee in the toolbar's group, next to Sponsor (PIP-1535)", () => {
    assert.ok((FEED_TOOLBAR_KEYS as readonly string[]).includes("committee"));
    assert.ok(!(FEED_SIDEBAR_KEYS as readonly string[]).includes("committee"));
    assert.ok((FEED_FILTER_KEYS as readonly string[]).includes("committee"));
  });

  it("treats every pane and toolbar filter as narrowing, but not the session, search or sort", () => {
    for (const key of [...FEED_SIDEBAR_KEYS, ...FEED_TOOLBAR_KEYS]) {
      if (key === "sort") continue;
      assert.ok((FEED_FILTER_KEYS as readonly string[]).includes(key), key);
    }
    for (const key of ["cycle", "q", "sort"]) {
      assert.ok(!(FEED_FILTER_KEYS as readonly string[]).includes(key), key);
    }
  });
});

describe("canonicalFeedQuery", () => {
  it("matches a view saved before the move, with impact after status", () => {
    assert.equal(
      canonicalFeedQuery("status=in_committee&impact=Taxes&priority=high"),
      canonicalFeedQuery("priority=high&impact=Taxes&status=in_committee")
    );
  });

  it("is empty for a feed no filter narrows", () => {
    assert.equal(canonicalFeedQuery("cycle=2025-2026&sort=oldest&q=tax", FEED_FILTER_KEYS), "");
    assert.equal(canonicalFeedQuery("impact=all&watch=0&expert_role=assigned", FEED_FILTER_KEYS), "");
    assert.equal(canonicalFeedQuery("impact=Taxes", FEED_FILTER_KEYS), "impact=Taxes");
  });
});

describe("applyFeedQuery", () => {
  it("clears the category with the pane's keys and leaves it with the toolbar's", () => {
    const pane = new URLSearchParams("impact=Taxes&status=in_committee&bill_id=1");
    applyFeedQuery(pane, "", FEED_SIDEBAR_KEYS);
    assert.equal(pane.toString(), "status=in_committee&bill_id=1");

    const toolbar = new URLSearchParams("impact=Taxes&status=in_committee&bill_id=1");
    applyFeedQuery(toolbar, "", FEED_TOOLBAR_KEYS);
    assert.equal(toolbar.toString(), "impact=Taxes&bill_id=1");
  });
});
