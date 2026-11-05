import assert from "node:assert/strict";
import { beforeEach, describe, it } from "node:test";
import { createReaderScrollStore, type ReaderScrollStore } from "./readerScroll.ts";

describe("reader scroll position (PIP-1381)", () => {
  let store: ReaderScrollStore;

  beforeEach(() => {
    store = createReaderScrollStore();
  });

  it("gives back where each document and sub-tab was left", () => {
    store.remember("388.1764l", "original", 420);
    store.remember("18.1364", "original", 15);
    assert.equal(store.recall("388.1764l", "original"), 420);
    assert.equal(store.recall("18.1364", "original"), 15);
  });

  it("does not let the short Summary replace the Original position", () => {
    store.remember("388.1764l", "original", 420);
    // The browser cuts the scroll down when the shorter tab is shown.
    store.remember("388.1764l", "summary", 20);
    assert.equal(store.recall("388.1764l", "original"), 420);
    assert.equal(store.recall("388.1764l", "summary"), 20);
  });

  it("starts a document never scrolled at the top", () => {
    assert.equal(store.recall("unseen", "original"), 0);
  });

  it("keeps the last position, and forgets one scrolled back to the top", () => {
    store.remember("a", "original", 300);
    store.remember("a", "original", 120);
    assert.equal(store.recall("a", "original"), 120);
    store.remember("a", "original", 0);
    assert.equal(store.recall("a", "original"), 0);
  });

  it("forgets every sub-tab of a closed document, one or all", () => {
    store.remember("a", "original", 10);
    store.remember("a", "summary", 11);
    store.remember("b", "original", 20);
    store.forget("a");
    assert.equal(store.recall("a", "original"), 0);
    assert.equal(store.recall("a", "summary"), 0);
    assert.equal(store.recall("b", "original"), 20);
    store.forgetAll();
    assert.equal(store.recall("b", "original"), 0);
  });

  it("keeps a bounded number of positions, dropping the longest untouched", () => {
    for (let i = 0; i < 60; i += 1) store.remember(`doc-${i}`, "original", i + 1);
    assert.equal(store.recall("doc-0", "original"), 0);
    assert.equal(store.recall("doc-59", "original"), 60);
  });

  it("ignores an empty id", () => {
    store.remember("", "original", 99);
    assert.equal(store.recall("", "original"), 0);
    store.forget("");
  });
});
