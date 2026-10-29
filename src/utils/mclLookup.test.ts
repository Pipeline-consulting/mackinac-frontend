import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createMclLookup } from "./mclLookup.ts";
import type { MclResolution } from "./mclReferences.ts";

function found(docId: string): MclResolution {
  return { docId, docIds: new Set([docId]) };
}

/** A resolver that records each call and answers from a fixed corpus. */
function fakeResolver(corpus: Record<string, string>, fail = { times: 0 }) {
  const calls: string[][] = [];
  const resolve = async (sections: string[]) => {
    calls.push([...sections]);
    await new Promise((done) => setTimeout(done, 5));
    if (fail.times > 0) {
      fail.times -= 1;
      throw new Error("lookup failed");
    }
    return new Map(
      sections.filter((s) => corpus[s]).map((s) => [s, found(corpus[s])] as const)
    );
  };
  return { resolve, calls };
}

describe("createMclLookup", () => {
  it("looks a section up once, however many callers ask at the same time", async () => {
    const { resolve, calls } = fakeResolver({ "333.2221": "a", "333.2301": "b" });
    const lookup = createMclLookup(resolve);
    await Promise.all([
      lookup.lookUp(["333.2221"]),
      lookup.lookUp(["333.2221", "333.2301"]),
      lookup.lookUp(["333.2221"]),
    ]);
    assert.deepEqual(calls, [["333.2221"], ["333.2301"]]);
    assert.equal(lookup.knownDocs(["333.2221"]).get("333.2221")?.docId, "a");
    assert.equal(lookup.knownDocs(["333.2301"]).get("333.2301")?.docId, "b");
  });

  it("does not ask again for a section it already knows", async () => {
    const { resolve, calls } = fakeResolver({ "333.2221": "a" });
    const lookup = createMclLookup(resolve);
    await lookup.lookUp(["333.2221"]);
    await lookup.lookUp(["333.2221"]);
    assert.equal(calls.length, 1);
  });

  it("records a missing section as null and reports it once", async () => {
    const { resolve } = fakeResolver({});
    const missing: string[] = [];
    const lookup = createMclLookup(resolve, (section) => missing.push(section));
    await lookup.lookUp(["999.9999"]);
    await lookup.lookUp(["999.9999"]);
    assert.equal(lookup.knownDocs(["999.9999"]).get("999.9999"), null);
    assert.deepEqual(missing, ["999.9999"]);
  });

  it("leaves a failed section unknown so a later lookup retries it", async () => {
    const fail = { times: 1 };
    const { resolve, calls } = fakeResolver({ "333.2221": "a" }, fail);
    const lookup = createMclLookup(resolve);
    await assert.rejects(lookup.lookUp(["333.2221"]));
    assert.equal(lookup.knownDocs(["333.2221"]).has("333.2221"), false);
    await lookup.lookUp(["333.2221"]);
    assert.equal(calls.length, 2);
    assert.equal(lookup.knownDocs(["333.2221"]).get("333.2221")?.docId, "a");
  });

  it("keeps earlier answers' sections known when a new lookup fails", async () => {
    const fail = { times: 0 };
    const { resolve } = fakeResolver({ "500.3135": "statute", "333.2221": "a" }, fail);
    const lookup = createMclLookup(resolve);
    await lookup.lookUp(["500.3135"]);
    fail.times = 2;
    await assert.rejects(lookup.lookUp(["500.3135", "333.2221"]));
    const known = lookup.knownDocs(["500.3135", "333.2221"]);
    assert.equal(known.get("500.3135")?.docId, "statute");
    assert.equal(known.has("333.2221"), false);
  });

  it("does nothing for an empty list", async () => {
    const { resolve, calls } = fakeResolver({});
    await createMclLookup(resolve).lookUp([]);
    assert.equal(calls.length, 0);
  });
});
