import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { rewriteSuggestionOpening, shortSuggestionText } from "./aiSuggestionText.ts";

const HB_6432 =
  "The answer recommends support for HB 6432 as written because it imposes " +
  "an accountability condition on legislators' taxpayer-funded health benefits " +
  "rather than creating a new subsidy, carve-out, or mandate on private actors. " +
  "It characterizes the bill as consistent with limiting public benefit costs.";

describe("suggestion opening (PIP-1422)", () => {
  it("rewrites HB 6432 and keeps the reason", () => {
    const rewritten = rewriteSuggestionOpening("support", HB_6432);
    assert.ok(rewritten?.startsWith("The suggested position on this bill is Support "));
    assert.match(rewritten ?? "", /accountability condition/);
    assert.match(rewritten ?? "", /It characterizes the bill/);
    assert.doesNotMatch(rewritten ?? "", /the answer/i);
    assert.equal(rewriteSuggestionOpening("support", rewritten), rewritten);
  });

  it("uses the stored position when the prose disagrees", () => {
    const rewritten = rewriteSuggestionOpening(
      "oppose",
      "The answer recommends support for HB 1 because it lowers a tax.",
    );
    assert.ok(rewritten?.startsWith("The suggested position on this bill is Oppose for HB 1"));
  });

  it("rewrites the other leads the stored rows use", () => {
    const cases: Array<[string, string, string]> = [
      [
        "oppose",
        "The answer recommends opposing SB 1206 as written because it repeals preemption.",
        "The suggested position on this bill is Oppose on SB 1206 as written because",
      ],
      [
        "oppose",
        "The answer opposes HB 4088 as written because it expands a credit.",
        "The suggested position on this bill is Oppose on HB 4088 as written because",
      ],
      [
        "support",
        "The answer likely supports HB 4186 as written because it winds down a subsidy.",
        "The suggested position on this bill is Support on HB 4186 as written because",
      ],
      [
        "support",
        "The answer narrowly supports SB 668 as an administrative companion.",
        "The suggested position on this bill is Support on SB 668 as an administrative companion.",
      ],
      [
        "support",
        "The answer recommends supporting HB 4143 as introduced because it redirects revenue.",
        "The suggested position on this bill is Support on HB 4143 as introduced because",
      ],
    ];
    for (const [position, text, expected] of cases) {
      assert.ok(rewriteSuggestionOpening(position, text)?.startsWith(expected), text);
    }
  });

  it("leaves unrelated wording alone and covers the that-leads", () => {
    const plain = "The bill repeals a tax. Mackinac would support that repeal.";
    assert.equal(rewriteSuggestionOpening("support", plain), plain);
    const later =
      "HB 4144 would raise the corporate income tax. The answer opposes the bill as written.";
    assert.equal(rewriteSuggestionOpening("oppose", later), later);
    const infers =
      "The answer infers that the Mackinac Center would support HB 5243 as written because it separates two agencies.";
    assert.ok(
      rewriteSuggestionOpening("support", infers)?.startsWith(
        "The suggested position on this bill is Support on HB 5243 as written because",
      ),
    );
    const recommendsThat =
      "The answer recommends that the Mackinac Center would likely support SB 1027 as a modest deregulatory cleanup.";
    assert.ok(
      rewriteSuggestionOpening("support", recommendsThat)?.startsWith(
        "The suggested position on this bill is Support on SB 1027 as a modest",
      ),
    );
    const likelyAfter =
      "The answer recommends likely support for SB 647 as a conforming bill tied to SB 631.";
    assert.ok(
      rewriteSuggestionOpening("support", likelyAfter)?.startsWith(
        "The suggested position on this bill is Support for SB 647 as a conforming",
      ),
    );
    assert.equal(rewriteSuggestionOpening("support", null), null);
    assert.equal(rewriteSuggestionOpening("support", "  "), null);
  });

  it("keeps the opening in the email's short text", () => {
    const short = shortSuggestionText(rewriteSuggestionOpening("support", HB_6432));
    assert.ok(short?.startsWith("The suggested position on this bill is Support "));
    assert.match(short ?? "", /accountability condition/);
  });
});
