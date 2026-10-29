import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { MAX_HITS, findHits, normalizeQuery, type SearchSegment } from "./chatSearch.ts";

const seg = (text: string, block = 0): SearchSegment => ({ text, block });

/** The matched text, read back from the segments a hit points at. */
function read(segments: SearchSegment[], hits: ReturnType<typeof findHits>["hits"]): string[] {
  return hits.map((h) => {
    if (h.startSegment === h.endSegment) {
      return segments[h.startSegment].text.slice(h.startOffset, h.endOffset);
    }
    let out = segments[h.startSegment].text.slice(h.startOffset);
    for (let i = h.startSegment + 1; i < h.endSegment; i += 1) out += segments[i].text;
    return out + segments[h.endSegment].text.slice(0, h.endOffset);
  });
}

describe("normalizeQuery", () => {
  it("trims, collapses whitespace and lowercases", () => {
    assert.equal(normalizeQuery("  Tort   THRESHOLD \n"), "tort threshold");
    assert.equal(normalizeQuery("   "), "");
    assert.equal(normalizeQuery(""), "");
  });
});

describe("findHits", () => {
  it("finds every match in order, ignoring case", () => {
    const segments = [seg("The Tort threshold. A tort claim. TORT.")];
    const { hits, capped } = findHits(segments, "tort");
    assert.equal(capped, false);
    assert.deepEqual(read(segments, hits), ["Tort", "tort", "TORT"]);
    assert.deepEqual(hits.map((h) => h.startOffset), [4, 22, 34]);
  });

  it("returns nothing for an empty or blank query", () => {
    const segments = [seg("anything")];
    assert.deepEqual(findHits(segments, "").hits, []);
    assert.deepEqual(findHits(segments, "   ").hits, []);
  });

  it("returns nothing when there is no match", () => {
    assert.deepEqual(findHits([seg("hello world")], "zebra").hits, []);
  });

  it("matches a term split across inline markup in the same block", () => {
    const segments = [seg("the tort ", 1), seg("threshold", 1), seg(" applies", 1)];
    const { hits } = findHits(segments, "tort threshold");
    assert.equal(hits.length, 1);
    assert.equal(hits[0].startSegment, 0);
    assert.equal(hits[0].endSegment, 1);
    assert.deepEqual(read(segments, hits), ["tort threshold"]);
  });

  it("matches inside a word that markup splits", () => {
    const segments = [seg("MC", 1), seg("L 500", 1)];
    assert.deepEqual(read(segments, findHits(segments, "mcl 500").hits), ["MCL 500"]);
  });

  it("does not match across two blocks", () => {
    const segments = [seg("first paragraph ends tort", 1), seg("threshold starts the next", 2)];
    assert.deepEqual(findHits(segments, "tort threshold").hits, []);
    assert.equal(findHits(segments, "tort").hits.length, 1);
  });

  it("reads any whitespace run as one space", () => {
    const segments = [seg("tort\n   threshold and tort  \t threshold")];
    assert.equal(findHits(segments, "tort threshold").hits.length, 2);
    assert.equal(findHits(segments, "tort   threshold").hits.length, 2);
  });

  it("does not overlap matches", () => {
    const segments = [seg("aaaa")];
    assert.equal(findHits(segments, "aa").hits.length, 2);
  });

  it("keeps offsets right after collapsed whitespace", () => {
    const segments = [seg("a    b target")];
    const { hits } = findHits(segments, "target");
    assert.equal(segments[0].text.slice(hits[0].startOffset, hits[0].endOffset), "target");
  });

  it("handles emoji and other two-unit characters", () => {
    const segments = [seg("ok 👍 fine 👍 done")];
    const { hits } = findHits(segments, "👍");
    assert.equal(hits.length, 2);
    assert.deepEqual(read(segments, hits), ["👍", "👍"]);
    assert.equal(findHits(segments, "fine").hits[0].startOffset, 6);
  });

  it("keeps positions when a character changes length when lowercased", () => {
    const segments = [seg("İstanbul tort")];
    const { hits } = findHits(segments, "tort");
    assert.equal(segments[0].text.slice(hits[0].startOffset, hits[0].endOffset), "tort");
  });

  it("matches punctuation and regex characters literally", () => {
    const segments = [seg("cite MCL 500.3135(1)(a) and 5*3 [x]")];
    assert.equal(findHits(segments, "500.3135(1)(a)").hits.length, 1);
    assert.equal(findHits(segments, "5*3").hits.length, 1);
    assert.equal(findHits(segments, "[x]").hits.length, 1);
    assert.equal(findHits(segments, ".*").hits.length, 0);
  });

  it("stops at the cap and says so", () => {
    const segments = [seg("a ".repeat(MAX_HITS + 50))];
    const { hits, capped } = findHits(segments, "a");
    assert.equal(hits.length, MAX_HITS);
    assert.equal(capped, true);
  });

  it("is not capped at exactly the limit", () => {
    const segments = [seg("a ".repeat(MAX_HITS))];
    const { hits, capped } = findHits(segments, "a");
    assert.equal(hits.length, MAX_HITS);
    assert.equal(capped, false);
  });

  it("handles a chat with 100 long turns quickly", () => {
    const turn = "The no-fault tort threshold applies under MCL 500.3135 when a serious impairment exists. ".repeat(60);
    const segments: SearchSegment[] = [];
    for (let i = 0; i < 100; i += 1) {
      segments.push(seg(turn, i * 2));
      segments.push(seg(" bold ", i * 2));
      segments.push(seg(turn, i * 2 + 1));
    }
    const started = Date.now();
    const { hits } = findHits(segments, "serious impairment");
    assert.ok(Date.now() - started < 1000, "search took too long");
    assert.equal(hits.length, MAX_HITS);
  });
});
