import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { sortOfficialCategories } from "./officialCategories.ts";

describe("sortOfficialCategories", () => {
  it("orders the database's list alphabetically, ignoring case, and drops blanks", () => {
    assert.deepEqual(sortOfficialCategories(["crimes: animals", "", "Corrections: parole"]), [
      "Corrections: parole",
      "crimes: animals",
    ]);
  });

  it("keeps a value exactly as stored, so the feed's exact match still finds its bills", () => {
    assert.deepEqual(sortOfficialCategories([" Taxation: income "]), [" Taxation: income "]);
  });
});
