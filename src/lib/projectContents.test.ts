import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { describeProjectContents } from "./projectContents.ts";

const EMPTY = { documents: 0, libraryDocuments: 0, links: 0, files: 0, notes: 0 };

describe("describeProjectContents", () => {
  it("names every kind the project holds, and leaves out the rest", () => {
    assert.equal(
      describeProjectContents({ documents: 2, libraryDocuments: 12, links: 1, files: 5, notes: 1 }),
      "2 documents, 12 saved library documents (kept in the library), 1 link, 5 files and 1 note"
    );
    // The case that read "all 0 documents".
    assert.equal(describeProjectContents({ ...EMPTY, libraryDocuments: 12, files: 5 }), "12 saved library documents (kept in the library) and 5 files");
    assert.equal(describeProjectContents({ ...EMPTY, libraryDocuments: 1 }), "1 saved library document (kept in the library)");
    assert.equal(describeProjectContents({ ...EMPTY, documents: 1 }), "1 document");
  });

  it("is empty for an empty project", () => {
    assert.equal(describeProjectContents(EMPTY), "");
  });
});
