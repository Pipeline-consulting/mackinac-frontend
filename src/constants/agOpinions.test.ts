import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { citesCurrentAgOpinion, citesHistoricalAgOpinion } from "./agOpinions.ts";

const AG = "Michigan Attorney General Opinions";

// A source as the agentic chat stores it: the document id, the page it opens, and
// the metadata the Sources list and the notices read.
const source = (id: string, title: string, metadata: Record<string, unknown> = {}) => ({
  id,
  title,
  url: `/regulation/${id}`,
  metadata: { id, title, source: "Mackinac Website Publications/Articles", ...metadata },
});

const CAPCON_1 = source("65f1a0000000000000000001", "Michigan faces $415M bill for botched benefit errors");
const CAPCON_2 = source("65f1a0000000000000000002", "Overpayments in state food program spike 1,852% in one year");
const MCL = source("65f1a0000000000000000003", "400.111e Sanctions", { source: "Michigan Compiled Laws" });
const OAG_5794 = source("65f1a0000000000000000010", "OAG 5794 (1980)", { source: AG });
const OAG_6949 = source("65f1a0000000000000000011", "OAG 6949 (1997)", { source: AG });
const OAG_4576 = source("65f1a0000000000000000012", "OAG 4576 (1967)", { source: AG });
const OAG_OLD = source("65f1a0000000000000000013", "Printed number 24369", { source: AG, is_historical: true });

// What the 24 sources of PIP-1418 looked like: the CapCon articles and statutes the
// answer used, plus four AG opinions the search happened to return.
const RETRIEVED = [CAPCON_1, CAPCON_2, MCL, OAG_5794, OAG_6949, OAG_4576, OAG_OLD];

const link = (doc: { id: string; title: string }, base = "") => `[${doc.title}](${base}/regulation/${doc.id})`;

describe("AG notices follow the opinions an answer cites (PIP-1418)", () => {
  it("shows no notice when AG opinions were only retrieved, not cited", () => {
    const answer = `The audit is covered in ${link(CAPCON_1)} and ${link(CAPCON_2)}; see also ${link(MCL)}.`;
    assert.equal(citesCurrentAgOpinion(answer, RETRIEVED), false);
    assert.equal(citesHistoricalAgOpinion(answer, RETRIEVED), false);
  });

  it("shows the current notice, and only it, for a cited michigan.gov opinion", () => {
    const answer = `The Attorney General has said so (${link(OAG_6949)}).`;
    assert.equal(citesCurrentAgOpinion(answer, RETRIEVED), true);
    assert.equal(citesHistoricalAgOpinion(answer, RETRIEVED), false);
  });

  it("shows the historical notice, and only it, for a cited bound-report letter", () => {
    const answer = `An old letter covers this (${link(OAG_OLD)}).`;
    assert.equal(citesCurrentAgOpinion(answer, RETRIEVED), false);
    assert.equal(citesHistoricalAgOpinion(answer, RETRIEVED), true);
  });

  it("shows both notices when both kinds are cited", () => {
    const answer = `${link(OAG_4576)} and, earlier, ${link(OAG_OLD)}.`;
    assert.equal(citesCurrentAgOpinion(answer, RETRIEVED), true);
    assert.equal(citesHistoricalAgOpinion(answer, RETRIEVED), true);
  });

  it("reads the same answer the same way whether or not it was just streamed", () => {
    // The notice depends on the answer text and the sources only, so a live answer and
    // the same answer reopened from history cannot differ.
    const answer = `See ${link(OAG_5794)}.`;
    const live = [citesCurrentAgOpinion(answer, RETRIEVED), citesHistoricalAgOpinion(answer, RETRIEVED)];
    const reopened = [citesCurrentAgOpinion(answer, [...RETRIEVED]), citesHistoricalAgOpinion(answer, [...RETRIEVED])];
    assert.deepEqual(live, reopened);
  });

  it("finds a cited opinion whichever way the answer links to it", () => {
    const abs = `[OAG 5794](https://research.mackinac.org/regulation/${OAG_5794.id})`;
    const query = `[OAG 5794](/chat?doc_id=${OAG_5794.id})`;
    const html = `<a href="/regulation/${OAG_5794.id}?from=chat">OAG 5794</a>`;
    const bare = `Read it at https://research.mackinac.org/regulation/${OAG_5794.id}.`;
    for (const answer of [abs, query, html, bare]) {
      assert.equal(citesCurrentAgOpinion(answer, RETRIEVED), true, answer);
    }
  });

  it("matches a whole document id, never the start of another", () => {
    const longer = `[Other](/regulation/${OAG_5794.id}99)`;
    assert.equal(citesCurrentAgOpinion(longer, RETRIEVED), false);
    const shorter = source("65f1a00000000000000000", "Short id", { source: AG });
    assert.equal(citesCurrentAgOpinion(`[x](/regulation/${OAG_5794.id})`, [shorter]), false);
  });

  it("identifies a source by its metadata id or its url when the top-level id is missing", () => {
    const viaMetadata = { metadata: { id: OAG_5794.id, source: AG } };
    const viaUrl = { url: `/regulation/${OAG_5794.id}`, metadata: { source: AG } };
    const viaAbsoluteUrl = { metadata: { url: `https://research.mackinac.org/regulation/${OAG_5794.id}`, source: AG } };
    const answer = `[OAG 5794](/regulation/${OAG_5794.id})`;
    for (const one of [viaMetadata, viaUrl, viaAbsoluteUrl]) {
      assert.equal(citesCurrentAgOpinion(answer, [one]), true, JSON.stringify(one));
    }
  });

  it("shows no notice for an opinion the sources do not describe", () => {
    // Nothing says what the linked document is, so nothing says which notice it needs.
    assert.equal(citesCurrentAgOpinion(`[OAG](/regulation/${OAG_5794.id})`, []), false);
    assert.equal(citesCurrentAgOpinion(`[OAG](/regulation/${OAG_5794.id})`, undefined), false);
  });

  it("copes with a missing answer or odd sources", () => {
    assert.equal(citesCurrentAgOpinion(undefined, RETRIEVED), false);
    assert.equal(citesCurrentAgOpinion("", RETRIEVED), false);
    assert.equal(citesHistoricalAgOpinion(null, null), false);
    assert.equal(citesCurrentAgOpinion("[x](/regulation/1)", [null, "text", { metadata: null }]), false);
  });
});
