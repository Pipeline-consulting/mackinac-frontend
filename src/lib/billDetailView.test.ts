import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  expandedBillUrl,
  readExpandedPreference,
  writeExpandedPreference,
} from "./billDetailView.ts";

function memoryStorage() {
  const values = new Map<string, string>();
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => void values.set(key, value),
    removeItem: (key: string) => void values.delete(key),
  };
}

describe("expanded bill view preference", () => {
  it("is off until chosen, and can be turned off again", () => {
    const storage = memoryStorage();
    assert.equal(readExpandedPreference(storage, "user-1"), false);
    writeExpandedPreference(storage, "user-1", true);
    assert.equal(readExpandedPreference(storage, "user-1"), true);
    writeExpandedPreference(storage, "user-1", false);
    assert.equal(readExpandedPreference(storage, "user-1"), false);
  });

  it("belongs to one user", () => {
    const storage = memoryStorage();
    writeExpandedPreference(storage, "user-1", true);
    assert.equal(readExpandedPreference(storage, "user-2"), false);
  });

  it("falls back to the side panel when storage is blocked", () => {
    const blocked = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
      removeItem: () => {
        throw new Error("blocked");
      },
    };
    assert.equal(readExpandedPreference(blocked, "user-1"), false);
    assert.doesNotThrow(() => writeExpandedPreference(blocked, "user-1", true));
  });
});

describe("expanded bill link", () => {
  it("opens the bill's larger view on the feed", () => {
    const url = new URL(expandedBillUrl("https://research.mackinac.org", "abc-123"));
    assert.equal(url.pathname, "/feed");
    assert.equal(url.searchParams.get("bill_id"), "abc-123");
    assert.equal(url.searchParams.get("expanded"), "1");
  });
});
