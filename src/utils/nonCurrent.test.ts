import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { DEFAULT_LEGISLATIVE_CYCLE } from "../data/bills.ts";
import { nonCurrentBill, nonCurrentOf, SESSION_LAW_NOTICE } from "./nonCurrent.ts";

const MCL = "Michigan Compiled Laws";
const BILLS = "Michigan Legislature Bills";

describe("session laws (PIP-1641)", () => {
  it("are always marked historical, by source or by document type", () => {
    assert.equal(nonCurrentOf({ source: "Michigan Historical Session Laws" })?.kind, "historical-law");
    assert.equal(nonCurrentOf({ documentType: "historical_session_law" })?.kind, "historical-law");
  });

  it("show the backend's notice, or ours when a record has none", () => {
    assert.equal(
      nonCurrentOf({ source: "Michigan Historical Session Laws", disclaimer: " From the backend. " })?.notice,
      "From the backend."
    );
    assert.equal(nonCurrentOf({ source: "Michigan Historical Session Laws" })?.notice, SESSION_LAW_NOTICE);
  });
});

describe("repealed Compiled Laws sections (PIP-1641)", () => {
  it("are marked from the title, with or without the section number", () => {
    for (const title of [
      "380.1341 Repealed. 1995, Act 289",
      "380.1341a Repealed. 1995, Act 289",
      "MCL 750.40 repealed. 2023, Act 12, Eff. Feb. 13, 2024.",
      "Repealed. 1995, Act 289", // a chapter list shows the title without the number
      "18.1364 Repealed. 1990, Act 1, stored under 18.1364.",
      "750.40 Repealed by 2023, Act 12.",
      "123.45 REPEALED 1937",
      "10.31-10.33 Repealed. 1995, Act 289",
      "10.31 - 10.33a Repealed. 1995, Act 289",
      "750.40 Repealed. 2023 Act 12",
      "206.1 Repealed. 1995 PA 289",
      "206.2 Repealed. 1995 P.A. 289",
      "206.3 Repealed. 1995, Eff. Jan. 1, 1996.",
      "380.5 Repealed by Act 289 of 1995",
      "380.6 Repealed by Public Act 289 of 1995.",
    ]) {
      const marker = nonCurrentOf({ source: MCL, title });
      assert.equal(marker?.kind, "repealed", title);
      assert.match(marker!.notice, /This section has been repealed/);
    }
  });

  it("leave a current section alone", () => {
    for (const title of [
      "Act 451 of 1976, MCL 324.101 — local fixture",
      "MCL 18.1364 — local fixture",
      "324.101 Definitions.",
      "333.1101 Short title; amended, not repealed.",
      "8.5 Repealed acts; effect.",
      "Repealed statutes; saving clause.",
      "MCL 8.4 Repealed acts not revived",
      "Repealed 1990 legislation; saving clause.",
      "8.6 Repealed 1990 legislation; saving clause.",
      "8.7 Repealed by implication; construction.",
      "8.8 Repealed by act of the legislature; effect.",
    ]) {
      assert.equal(nonCurrentOf({ source: MCL, title }), null, title);
    }
  });

  it("do not read another source's title", () => {
    assert.equal(nonCurrentOf({ source: "Mackinac Website Publications/Articles", title: "380.1 Repealed. 2000" }), null);
  });

  it("honor the backend flag when a record has one", () => {
    assert.equal(nonCurrentOf({ source: MCL, title: "324.101 Definitions.", isRepealed: true })?.kind, "repealed");
    assert.match(nonCurrentOf({ source: "Michigan Administrative Code", isRepealed: true })!.notice, /This rule/);
  });
});

describe("bills (PIP-1641)", () => {
  it("from the current session are not marked", () => {
    assert.equal(nonCurrentBill(DEFAULT_LEGISLATIVE_CYCLE), null);
    assert.equal(nonCurrentOf({ source: BILLS, legislativeCycle: DEFAULT_LEGISLATIVE_CYCLE }), null);
  });

  it("from a session that has ended are marked with that session", () => {
    const marker = nonCurrentBill("2023-2024");
    assert.equal(marker?.kind, "past-session");
    assert.equal(marker?.detail, "2023–2024");
    assert.match(marker!.notice, /2023–2024 legislative session, which has ended/);
  });

  it("read the session from a chat source's title when nothing else gives it", () => {
    assert.equal(nonCurrentOf({ source: BILLS, title: "SB 731 (2023-2024), Introduced: Tax act" })?.detail, "2023–2024");
    assert.equal(nonCurrentOf({ source: BILLS, title: `SB 731 (${DEFAULT_LEGISLATIVE_CYCLE}), Introduced: Tax act` }), null);
    assert.equal(nonCurrentOf({ source: BILLS, title: "SB 731 introduced" }), null);
  });

  it("from a session later than the current one are not marked, even before the constant moves on", () => {
    const start = Number(DEFAULT_LEGISLATIVE_CYCLE.slice(0, 4));
    assert.equal(nonCurrentBill(`${start + 2}-${start + 3}`), null);
    assert.equal(nonCurrentBill(`${start + 10}-${start + 11}`), null);
    assert.equal(nonCurrentOf({ source: BILLS, title: `SB 1 (${start + 2}-${start + 3}), Introduced: New session` }), null);
    assert.equal(nonCurrentBill(`${start - 2}-${start - 1}`)?.kind, "past-session");
    assert.equal(nonCurrentBill("1997-1998")?.detail, "1997–1998");
  });

  it("are not marked on a value that is not a session", () => {
    for (const cycle of ["", "all", null, undefined, "2023", " 2023-2024x", "2023–2024"]) assert.equal(nonCurrentBill(cycle), null);
    // Spaces around a session are trimmed.
    assert.equal(nonCurrentBill(" 2023-2024 ")?.kind, "past-session");
  });

  it("are not guessed for another source that happens to name a session", () => {
    assert.equal(nonCurrentOf({ source: "Michigan House and Senate Fiscal Agency Analyses", legislativeCycle: "2023-2024" }), null);
  });
});

describe("everything else (PIP-1641)", () => {
  it("is not marked", () => {
    for (const item of [
      null,
      undefined,
      {},
      { source: "Michigan Administrative Code", title: "R 324.101 Local fixture rule" },
      { source: "Michigan Constitution Archive", title: "Article I" },
      { source: "Michigan Attorney General Opinions", title: "OAG 7001" },
      { source: "Mackinac Website Publications/Articles", title: "Why we won" },
    ]) {
      assert.equal(nonCurrentOf(item), null);
    }
  });
});
