import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { emptyPickerMessage, onlyArchived, withoutArchived } from "./projectArchives.ts";

const projects = [{ id: "a" }, { id: "b" }, { id: "c" }, { id: "d" }];
const ids = (list: Array<{ id: string }>) => list.map((p) => p.id);

describe("withoutArchived (PIP-1636)", () => {
  it("hides archived projects and keeps the order", () => {
    assert.deepEqual(ids(withoutArchived(projects, new Set(["b", "d"]))), ["a", "c"]);
  });

  it("returns every project, as a new list, when nothing is archived", () => {
    const shown = withoutArchived(projects, new Set());
    assert.deepEqual(ids(shown), ["a", "b", "c", "d"]);
    assert.notEqual(shown, projects);
  });

  it("keeps an archived project that is selected or already holds the item", () => {
    assert.deepEqual(ids(withoutArchived(projects, new Set(["b", "d"]), ["d"])), ["a", "c", "d"]);
    assert.deepEqual(ids(withoutArchived(projects, new Set(["b"]), new Set(["b", "zzz"]))), ["a", "b", "c", "d"]);
  });

  it("ignores archived ids that are not in the list", () => {
    assert.deepEqual(ids(withoutArchived(projects, new Set(["gone"]))), ["a", "b", "c", "d"]);
  });
});

describe("onlyArchived (PIP-1636)", () => {
  it("lists the archived projects in their original order", () => {
    assert.deepEqual(ids(onlyArchived(projects, new Set(["d", "a"]))), ["a", "d"]);
    assert.deepEqual(onlyArchived(projects, new Set()), []);
  });
});

describe("emptyPickerMessage (PIP-1636)", () => {
  it("says the projects are archived when there are some, and that there are none otherwise", () => {
    assert.match(emptyPickerMessage(3, "link"), /^All your projects are archived\. .* to save this link\.$/);
    assert.equal(emptyPickerMessage(0, "document"), "No projects yet. Create one to save this document.");
  });
});
