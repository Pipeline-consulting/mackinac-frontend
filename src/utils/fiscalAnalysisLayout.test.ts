import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { PAGE_FOOTER_PATTERNS } from "./fiscalAnalysisLayout.ts";

// The same patterns, in the same order, that stripLetterhead runs.
const strip = (text: string) =>
  PAGE_FOOTER_PATTERNS.reduce((out, pattern) => out.replace(pattern, " "), text)
    .replace(/\s+/g, " ")
    .trim();

describe("SFA page footers", () => {
  it("removes every bill of a slash-joined footer (SB 357, 11/7/25)", () => {
    assert.equal(
      strip("could change by differing magnitudes Page 2 of 2 sb357/358/2526 at rates that are"),
      "could change by differing magnitudes at rates that are"
    );
  });

  it("removes the stored SB 357 footer and leaves the SFA address for the letterhead rule", () => {
    // The stored 11/7/25 text, with the address between the page stamp and the
    // footer. stripLetterhead drops "Bill Analysis @ …" right after these patterns.
    assert.equal(
      strip(
        "differing magnitudes Page 2 of 2 Bill Analysis @ www.senate.michigan.gov/sfa sb357/358/2526 at rates"
      ),
      "differing magnitudes Bill Analysis @ www.senate.michigan.gov/sfa at rates"
    );
  });

  it("removes ranges, ampersands, lists, substitutes, et al. and repeated-chamber footers", () => {
    for (const footer of [
      "sb731-732/2526",
      "sb973-978/2526",
      "sb512&513/0304",
      "sb29-34/36-39/2526",
      "sb176/330/364/2324",
      "sb180etal./0102",
      "sb214etal/0304",
      "sb1055-1060etal./9900",
      "hb4733&4734/0506",
      "hb4102(s-1)/1516",
      "sb21&hb4524/9798",
      "sb966/hb5806/5807/2526",
      "sb554,729-731/9798",
      "sb747etc./9798",
      "sb747etc/9798",
      "HB4101(S-1)/1516",
      "SB 357/2526",
      "sb85/2021",
    ]) {
      assert.equal(strip(`before ${footer} after`), "before after", footer);
    }
  });

  it("removes a footer that lost its sb/hb after the page stamp or SFA address", () => {
    assert.equal(strip("is $2.0 million Page 5 of 8 878/2526 Sec. 310."), "is $2.0 million Sec. 310.");
    assert.equal(strip("is $2.0 million Page 2 of 3 Pages 878/2526 Sec. 310."), "is $2.0 million Sec. 310.");
    assert.equal(
      strip("Bill Analysis @ www.senate.michigan.gov/sfa 4047/2526 FISCAL IMPACT"),
      "Bill Analysis @ www.senate.michigan.gov/sfa FISCAL IMPACT"
    );
    assert.equal(
      strip("Bill Analysis @ www.senate.michigan.gov/sfa/ 5819 5824 /1112 House Bill 5824"),
      "Bill Analysis @ www.senate.michigan.gov/sfa/ House Bill 5824"
    );
    assert.equal(
      strip("Bill Analysis @ www.senate.michigan.gov/sfa 559,561&912/2526 FISCAL IMPACT"),
      "Bill Analysis @ www.senate.michigan.gov/sfa FISCAL IMPACT"
    );
    assert.equal(strip("credit. Page 4 of 8 5324,5328&5329/0506 The bill"), "credit. The bill");
  });

  it("leaves body numbers and dates alone", () => {
    for (const text of [
      "the rate fell 878/2526 times",
      "enacted on 10/28/2025 by the Senate",
      "a 40%/60% split of $1,000/2025",
      "Public Act 57 of 2018 amended HB 4047 and SB 357.",
      "SB 1-10/12/2025 hearing",
      "HB 4001-10/1/25 hearing",
      "HB 5/12/2025 hearing",
      "SB 5, 10/1/2025 hearing",
      "SB 1,10/12/2025 hearing",
      "SB 5 & HB 10/12/2025 hearing",
    ]) {
      assert.equal(strip(text), text);
    }
  });

  it("keeps a date that opens the page after the stamp", () => {
    assert.equal(strip("services. Page 2 of 4 10/1/2025 the department"), "services. 10/1/2025 the department");
    assert.equal(strip("Page 2 of 4 12/31/2024 through 9/30/2025"), "12/31/2024 through 9/30/2025");
    assert.equal(strip("Page 1 of 2 2025/2026 budget"), "2025/2026 budget");
    assert.equal(strip("Page 2 of 4 2 3/2025 rate"), "2 3/2025 rate");
  });

  it("does not run a footer into a date after it", () => {
    assert.equal(strip("sb357/2526 - 10/15/2025 hearing"), "- 10/15/2025 hearing");
  });
});
