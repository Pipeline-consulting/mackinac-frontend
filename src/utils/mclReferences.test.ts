import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  extractMclSections,
  linkMclReferences,
  mclSectionsInText,
  splitMclReferences,
  splitStoppedAnswer,
  type MclDocs,
  type MclResolution,
} from "./mclReferences.ts";

function found(docId: string, ...others: string[]): MclResolution {
  return { docId, docIds: new Set([docId, ...others]) };
}

const DOCS: MclDocs = new Map<string, MclResolution | null>([
  ["333.2221", found("aaa111")],
  ["333.2230", found("aaa230")],
  ["333.2301", found("aaa301")],
  ["333.2305", found("aaa305")],
  ["500.3135", found("statute3135", "statute3135-copy")],
  ["388.1764l", found("lll764")],
  ["388.1618", found("sch1618")],
  ["15.231", found("foia231")],
  ["205.54aa", found("tax54aa")],
  ["168.509aa", found("elec509aa")],
  ["8.3a", found("con3a")],
  ["8.3b", found("con3b")],
  ["117.4a", found("home4a")],
  ["117.4b", found("home4b")],
  ["380.1212", found("sch1212")],
  ["380.1351a", found("sch1351a")],
  ["400.57e", found("soc57e")],
  ["999.9999", null],
]);

describe("extractMclSections", () => {
  it("lists each distinct section once, in order", () => {
    assert.deepEqual(
      extractMclSections("See MCL 333.2221 and (MCL 333.2301), then MCL 333.2221 again."),
      ["333.2221", "333.2301"]
    );
  });

  it("reads lettered sections, ranges and MCL links", () => {
    assert.deepEqual(
      extractMclSections("MCL 388.1764l; MCL 333.2221 to 333.2230; [MCL 500.3135](/regulation/x)"),
      ["388.1764l", "333.2221", "333.2230", "500.3135"]
    );
  });

  it("lowercases a lettered section", () => {
    assert.deepEqual(extractMclSections("MCL 388.1764L"), ["388.1764l"]);
  });

  it("ignores code, other citations and text with no MCL", () => {
    assert.deepEqual(extractMclSections("`MCL 333.2221` and ```\nMCL 333.2301\n```"), []);
    assert.deepEqual(extractMclSections("R 285.112 and OAG 6888 and 5.25 percent"), []);
    assert.deepEqual(extractMclSections(""), []);
  });
});

describe("plain-text references (symptom B)", () => {
  it("links a parenthetical reference", () => {
    assert.equal(
      linkMclReferences("Sets priorities (MCL 333.2221).", DOCS),
      "Sets priorities ([MCL 333.2221](/regulation/aaa111))."
    );
  });

  it("links every reference in a list of bullets", () => {
    const text = "- one (MCL 333.2221)\n- two (MCL 333.2301)\n- three (MCL 333.2305)";
    assert.equal(
      linkMclReferences(text, DOCS),
      [
        "- one ([MCL 333.2221](/regulation/aaa111))",
        "- two ([MCL 333.2301](/regulation/aaa301))",
        "- three ([MCL 333.2305](/regulation/aaa305))",
      ].join("\n")
    );
  });

  it("links a reference at the start of the text and after a sentence", () => {
    assert.equal(
      linkMclReferences("MCL 333.2221 applies. Also MCL 333.2301.", DOCS),
      "[MCL 333.2221](/regulation/aaa111) applies. Also [MCL 333.2301](/regulation/aaa301)."
    );
  });

  it("links a lettered section", () => {
    assert.equal(
      linkMclReferences("under MCL 388.1764l, the state", DOCS),
      "under [MCL 388.1764l](/regulation/lll764), the state"
    );
  });

  it("links a two-letter section and does not rewrite it as the one-letter sibling", () => {
    const linked = linkMclReferences("MCL 205.54aa exempts sales", DOCS);
    assert.equal(linked, "[MCL 205.54aa](/regulation/tax54aa) exempts sales");
    assert.equal(linked.includes("205.54a)"), false);
    assert.equal(linkMclReferences("MCL 205.54aaa", DOCS), "MCL 205.54aaa");
    assert.equal(
      linkMclReferences("MCL 168.509aa", DOCS),
      "[MCL 168.509aa](/regulation/elec509aa)"
    );
  });

  it("links a short section number", () => {
    assert.equal(
      linkMclReferences("FOIA, MCL 15.231, requires", DOCS),
      "FOIA, [MCL 15.231](/regulation/foia231), requires"
    );
  });

  it("keeps the subsection with the cite", () => {
    assert.equal(
      linkMclReferences("MCL 500.3135(1)(a) allows", DOCS),
      "[MCL 500.3135(1)(a)](/regulation/statute3135) allows"
    );
  });

  it("accepts a section sign and the word Section", () => {
    assert.equal(
      linkMclReferences("MCL § 333.2221 and MCL Section 333.2301", DOCS),
      "[MCL § 333.2221](/regulation/aaa111) and [MCL Section 333.2301](/regulation/aaa301)"
    );
  });

  it("links both ends of a range and each member of a list", () => {
    assert.equal(
      linkMclReferences("MCL 333.2221 to 333.2230", DOCS),
      "[MCL 333.2221](/regulation/aaa111) to [333.2230](/regulation/aaa230)"
    );
    assert.equal(
      linkMclReferences("MCL 333.2221–333.2230", DOCS),
      "[MCL 333.2221](/regulation/aaa111)–[333.2230](/regulation/aaa230)"
    );
    assert.equal(
      linkMclReferences("MCLs 333.2221, 333.2301 and 333.2305", DOCS),
      "[MCLs 333.2221](/regulation/aaa111), [333.2301](/regulation/aaa301) and [333.2305](/regulation/aaa305)"
    );
  });

  it("links a list that repeats MCL, and a range after a list member", () => {
    assert.equal(
      linkMclReferences("MCL 388.1764l; MCL 333.2221 to 333.2230", DOCS),
      "[MCL 388.1764l](/regulation/lll764); [MCL 333.2221](/regulation/aaa111) to [333.2230](/regulation/aaa230)"
    );
  });

  it("does not read a number after a range word as a section", () => {
    assert.equal(
      linkMclReferences("MCL 333.2221 - 5.25 percent", DOCS),
      "[MCL 333.2221](/regulation/aaa111) - 5.25 percent"
    );
  });

  it("links a short lettered range and a short lettered list member", () => {
    assert.equal(
      linkMclReferences("MCL 8.3a to 8.3b", DOCS),
      "[MCL 8.3a](/regulation/con3a) to [8.3b](/regulation/con3b)"
    );
    assert.equal(
      linkMclReferences("MCLs 380.1212, 380.1351a and 400.57e", DOCS),
      "[MCLs 380.1212](/regulation/sch1212), [380.1351a](/regulation/sch1351a) and [400.57e](/regulation/soc57e)"
    );
    assert.equal(
      linkMclReferences("MCL 117.4a and MCL 117.4b", DOCS),
      "[MCL 117.4a](/regulation/home4a) and [MCL 117.4b](/regulation/home4b)"
    );
  });

  it("leaves a section that is not in the corpus, or not yet looked up, as text", () => {
    assert.equal(linkMclReferences("(MCL 999.9999)", DOCS), "(MCL 999.9999)");
    assert.equal(linkMclReferences("(MCL 111.1111)", DOCS), "(MCL 111.1111)");
  });

  it("links only the resolved section of a range", () => {
    assert.equal(
      linkMclReferences("MCL 333.2221 to 999.9999", DOCS),
      "[MCL 333.2221](/regulation/aaa111) to 999.9999"
    );
  });

  it("does not match MCL inside another word or a bare number", () => {
    assert.equal(linkMclReferences("XMCL 333.2221 and MCLX 333.2221", DOCS), "XMCL 333.2221 and MCLX 333.2221");
    assert.equal(linkMclReferences("MCL 333.2221x", DOCS), "MCL 333.2221x");
    assert.equal(linkMclReferences("MCL 333", DOCS), "MCL 333");
  });
});

describe("review fixes", () => {
  it("leaves a link whose label holds brackets intact", () => {
    const text = "See [MCL 333.2221 [note]](https://x.com) here";
    assert.equal(linkMclReferences(text, DOCS), text);
    assert.deepEqual(extractMclSections(text), ["333.2221"]);
  });

  it("repoints a bracketed label that opens the wrong document", () => {
    assert.equal(
      linkMclReferences("[MCL 500.3135 [as amended]](/regulation/mccormick)", DOCS),
      "[MCL 500.3135 [as amended]](/regulation/statute3135)"
    );
  });

  it("links a reference right after a tag or a link", () => {
    assert.equal(
      linkMclReferences("<b>MCL 333.2221</b>", DOCS),
      "<b>[MCL 333.2221](/regulation/aaa111)</b>"
    );
    assert.equal(
      linkMclReferences("[see](/a)MCL 333.2221", DOCS),
      "[see](/a)[MCL 333.2221](/regulation/aaa111)"
    );
    assert.deepEqual(extractMclSections("<b>MCL 333.2221</b>"), ["333.2221"]);
  });

  it("links a list member written with a section sign", () => {
    assert.equal(
      linkMclReferences("MCL 333.2221 and § 333.2230", DOCS),
      "[MCL 333.2221](/regulation/aaa111) and [§ 333.2230](/regulation/aaa230)"
    );
  });

  it("links a short range end with the chapter of the section before it", () => {
    assert.equal(
      linkMclReferences("MCL 333.2221–.2230", DOCS),
      "[MCL 333.2221](/regulation/aaa111)–[.2230](/regulation/aaa230)"
    );
    assert.deepEqual(extractMclSections("MCL 333.2221 to .2230"), ["333.2221", "333.2230"]);
  });

  it("drops an in-app link to a missing section even when the other label is only a description", () => {
    assert.equal(
      linkMclReferences(
        "[MCL 999.9999](/regulation/x) and [Income Tax Act § 30a](/regulation/x)",
        DOCS
      ),
      "MCL 999.9999 and [Income Tax Act § 30a](/regulation/x)"
    );
  });

  it("drops a link whose URL is shared with a case citation", () => {
    assert.equal(
      linkMclReferences("[MCL 999.9999](/regulation/x), [McCormick v. Carrier](/regulation/x)", DOCS),
      "MCL 999.9999, [McCormick v. Carrier](/regulation/x)"
    );
  });

  it("drops a link whose URL is shared with another MCL section", () => {
    assert.equal(
      linkMclReferences("[MCL 999.9999](/regulation/x) and [MCL 333.2221](/regulation/x)", DOCS),
      "MCL 999.9999 and [MCL 333.2221](/regulation/aaa111)"
    );
  });
});

describe("text that must not change", () => {
  it("skips inline code and fenced code", () => {
    const text = "Use `MCL 333.2221` or\n```\nMCL 333.2221\n```\n";
    assert.equal(linkMclReferences(text, DOCS), text);
  });

  it("skips URLs, autolinks, tags and images", () => {
    const text =
      "https://example.org/MCL 333.2221 <https://x.org/a> <span title=\"MCL 333.2221\">x</span> ![MCL 333.2221](a.png)";
    assert.equal(linkMclReferences(text, DOCS), text);
  });

  it("does not nest a link inside an existing link or anchor", () => {
    const text =
      "[the MCL 333.2221 statute](https://www.legislature.mi.gov/x) and <a href=\"/y\">MCL 333.2301</a>";
    assert.equal(linkMclReferences(text, DOCS), text);
  });

  it("returns text with no MCL untouched, including the empty string", () => {
    assert.equal(linkMclReferences("Nothing to see.", DOCS), "Nothing to see.");
    assert.equal(linkMclReferences("", DOCS), "");
  });

  it("is a no-op with no lookups", () => {
    const text = "See (MCL 333.2221) and [MCL 500.3135](/regulation/other).";
    assert.equal(linkMclReferences(text, new Map()), text);
  });

  it("is stable when run twice", () => {
    const once = linkMclReferences("See (MCL 333.2221) and MCL 333.2301.", DOCS);
    assert.equal(linkMclReferences(once, DOCS), once);
  });
});

describe("unsafe record ids", () => {
  it("never puts an id with URL characters into a link", () => {
    const docs: MclDocs = new Map([["333.2221", found("abc)](javascript:alert(1)")]]);
    assert.equal(linkMclReferences("(MCL 333.2221)", docs), "(MCL 333.2221)");
    assert.equal(
      linkMclReferences("[MCL 333.2221](/regulation/other)", docs),
      "[MCL 333.2221](/regulation/other)"
    );
  });
});

describe("links that point at the wrong document (symptom A)", () => {
  it("repoints an MCL link that opens another document", () => {
    assert.equal(
      linkMclReferences("In 1995 [MCL 500.3135](/regulation/mccormick) changed.", DOCS),
      "In 1995 [MCL 500.3135](/regulation/statute3135) changed."
    );
  });

  it("repoints it when the URL is absolute and keeps the case link as is", () => {
    const text =
      "[MCL 500.3135](https://research.mackinac.org/regulation/mccormick), " +
      "[McCormick v. Carrier](https://research.mackinac.org/regulation/mccormick)";
    assert.equal(
      linkMclReferences(text, DOCS),
      "[MCL 500.3135](/regulation/statute3135), " +
        "[McCormick v. Carrier](https://research.mackinac.org/regulation/mccormick)"
    );
  });

  it("keeps a link that already opens a record of the section", () => {
    const text = "[MCL 500.3135](/regulation/statute3135-copy)";
    assert.equal(linkMclReferences(text, DOCS), text);
  });

  it("repoints a statute link that reuses an AG opinion's URL", () => {
    assert.equal(
      linkMclReferences(
        "[MCL 388.1618](/regulation/oag6888) and [OAG 6888](/regulation/oag6888)",
        DOCS
      ),
      "[MCL 388.1618](/regulation/sch1618) and [OAG 6888](/regulation/oag6888)"
    );
  });

  it("leaves an external statute link alone", () => {
    const text = "[MCL 500.3135](https://www.legislature.mi.gov/Laws/MCL?objectName=mcl-500-3135)";
    assert.equal(linkMclReferences(text, DOCS), text);
  });

  it("matches a label with a subsection or caption", () => {
    assert.equal(
      linkMclReferences("[MCL 500.3135(1), Noneconomic loss](/regulation/mccormick)", DOCS),
      "[MCL 500.3135(1), Noneconomic loss](/regulation/statute3135)"
    );
  });

  it("drops a link to plain text when the section is not in the corpus and the URL is shared", () => {
    assert.equal(
      linkMclReferences(
        "[MCL 999.9999](/regulation/oag1) and [OAG 1](/regulation/oag1)",
        DOCS
      ),
      "MCL 999.9999 and [OAG 1](/regulation/oag1)"
    );
  });

  it("drops a unique in-app link when the section is not in the corpus", () => {
    assert.equal(
      linkMclReferences("[MCL 999.9999](/regulation/maybe-right)", DOCS),
      "MCL 999.9999"
    );
  });

  it("keeps an external link when the section is not in the corpus", () => {
    const text = "[MCL 999.9999](https://www.legislature.mi.gov/Laws/MCL?objectName=mcl-999-9999)";
    assert.equal(linkMclReferences(text, DOCS), text);
  });

  it("repoints a document link made on another of the app's hosts (PIP-1713)", () => {
    const docs: MclDocs = new Map([["2.2", found("69d91f52baa9c886b8b1f972")]]);
    assert.equal(
      linkMclReferences("[MCL 2.2](https://staging--mackinac-cen.netlify.app/regulation/000000000000000000000abc)", docs),
      "[MCL 2.2](/regulation/69d91f52baa9c886b8b1f972)"
    );
  });

  it("repoints a localhost link that opens the wrong document", () => {
    assert.equal(
      linkMclReferences("[MCL 500.3135](http://localhost:8080/regulation/mccormick)", DOCS),
      "[MCL 500.3135](/regulation/statute3135)"
    );
    assert.equal(
      linkMclReferences("[MCL 500.3135](http://127.0.0.1:8080/regulation/mccormick)", DOCS),
      "[MCL 500.3135](/regulation/statute3135)"
    );
    assert.equal(
      linkMclReferences("[MCL 205.54aa](http://localhost:8080/regulation/WRONG)", DOCS),
      "[MCL 205.54aa](/regulation/tax54aa)"
    );
  });

  it("leaves a link alone while its section is not looked up", () => {
    const text = "[MCL 111.1111](/regulation/whatever)";
    assert.equal(linkMclReferences(text, DOCS), text);
  });

  it("ignores a link whose label names no MCL section", () => {
    const text = "[Public Health Code](/regulation/other) and [MCL](/regulation/other)";
    assert.equal(linkMclReferences(text, DOCS), text);
  });
});

describe("large input", () => {
  it("handles a long answer full of brackets without stalling", () => {
    const chunk = "Intro [a] (b) [unclosed (MCL 333.2221) `x` text <p> [MCL 500.3135](/regulation/z) ";
    const text = chunk.repeat(1500);
    const started = Date.now();
    const out = linkMclReferences(text, DOCS);
    assert.ok(Date.now() - started < 1500, "linking took too long");
    assert.ok(out.includes("[MCL 333.2221](/regulation/aaa111)"));
    assert.ok(extractMclSections(text).length === 2);
  });

  it("handles an unclosed bracket run", () => {
    const text = "[".repeat(5000) + " MCL 333.2221";
    const started = Date.now();
    linkMclReferences(text, DOCS);
    assert.ok(Date.now() - started < 1500);
  });
});

describe("caching", () => {
  it("returns the same result for the same text and lookups", () => {
    const text = "See (MCL 333.2221).";
    const first = linkMclReferences(text, DOCS);
    assert.equal(linkMclReferences(text, DOCS), first);
  });

  it("does not reuse a result across different lookups", () => {
    const text = "See (MCL 333.2221).";
    const before = new Map<string, MclResolution | null>();
    assert.equal(linkMclReferences(text, before), text);
    const after = new Map<string, MclResolution | null>([["333.2221", found("aaa111")]]);
    assert.equal(linkMclReferences(text, after), "See ([MCL 333.2221](/regulation/aaa111)).");
  });
});

describe("splitStoppedAnswer", () => {
  it("holds back the last word, which may be cut off", () => {
    assert.deepEqual(splitStoppedAnswer("See MCL 333.2221 and MCL 333.22"), ["See MCL 333.2221 and MCL ", "333.22"]);
  });

  it("keeps a complete answer whole when it ends in a space", () => {
    assert.deepEqual(splitStoppedAnswer("See MCL 333.2221. "), ["See MCL 333.2221. ", ""]);
    assert.deepEqual(splitStoppedAnswer(""), ["", ""]);
  });

  it("links the complete part only", () => {
    const docs = new Map<string, MclResolution | null>([["333.2221", found("aaa111")]]);
    const [complete, tail] = splitStoppedAnswer("See MCL 333.2221 and (MCL 333.22");
    assert.equal(
      linkMclReferences(complete, docs) + tail,
      "See [MCL 333.2221](/regulation/aaa111) and (MCL 333.22"
    );
  });
});

describe("text that is not Markdown (PIP-1381)", () => {
  const joined = (text: string, docs: MclDocs, options = {}) =>
    splitMclReferences(text, docs, options).map((piece) => text.slice(piece.start, piece.end)).join("");

  it("lists each cited section once, in order", () => {
    assert.deepEqual(mclSectionsInText("MCL 333.2221 and 333.2301; MCL 333.2221 again, MCL 388.1764L"), [
      "333.2221",
      "333.2301",
      "388.1764l",
    ]);
    assert.deepEqual(mclSectionsInText("sections 364 and 364a, 1984 PA 431, 12.5 percent"), []);
    assert.deepEqual(mclSectionsInText(""), []);
  });

  it("cuts the text into pieces that cover all of it", () => {
    const text = "See MCL 333.2221 to .2230, then MCL 500.3135(1)(a) and 12.5 percent.";
    assert.equal(joined(text, DOCS), text);
    const linked = splitMclReferences(text, DOCS).filter((piece) => piece.section);
    assert.deepEqual(
      linked.map((piece) => [text.slice(piece.start, piece.end), piece.section]),
      [
        ["MCL 333.2221", "333.2221"],
        [".2230", "333.2230"],
        ["MCL 500.3135(1)(a)", "500.3135"],
      ]
    );
  });

  it("gives a known section its record and a missing one null", () => {
    const docs: MclDocs = new Map([["333.2221", found("aaa111")], ["333.9999", null]]);
    const pieces = splitMclReferences("MCL 333.2221 and 333.9999", docs).filter((piece) => piece.section);
    assert.equal(pieces[0].resolution?.docId, "aaa111");
    assert.equal(pieces[1].resolution, null);
  });

  it("leaves a section that was not looked up as plain text", () => {
    const pieces = splitMclReferences("MCL 333.2221 and 111.2222", new Map([["333.2221", found("aaa111")]]));
    assert.equal(pieces.filter((piece) => piece.section).length, 1);
  });

  it("skips the section being read, by number or by record", () => {
    const text = "MCL 333.2221 and MCL 333.2301";
    assert.deepEqual(
      splitMclReferences(text, DOCS, { skipSections: new Set(["333.2221"]) })
        .filter((piece) => piece.section)
        .map((piece) => piece.section),
      ["333.2301"]
    );
    assert.deepEqual(
      splitMclReferences(text, DOCS, { skipDocIds: new Set(["aaa301"]) })
        .filter((piece) => piece.section)
        .map((piece) => piece.section),
      ["333.2221"]
    );
    assert.equal(joined(text, DOCS, { skipSections: new Set(["333.2221"]) }), text);
  });

  it("is one plain piece when nothing is cited, and none for no text", () => {
    assert.deepEqual(splitMclReferences("No citation here.", DOCS), [{ start: 0, end: 17 }]);
    assert.deepEqual(splitMclReferences("", DOCS), []);
  });
});

describe("one link per section in each line (PIP-1070)", () => {
  it("links only the first mention of a section in a line", () => {
    assert.equal(
      linkMclReferences("MCL 333.2221 sets it, and MCL 333.2221 also limits it.", DOCS),
      "[MCL 333.2221](/regulation/aaa111) sets it, and MCL 333.2221 also limits it."
    );
  });

  it("links the first mention again in each line or bullet", () => {
    assert.equal(
      linkMclReferences("- MCL 333.2221 sets it.\n- MCL 333.2221 limits it.", DOCS),
      "- [MCL 333.2221](/regulation/aaa111) sets it.\n- [MCL 333.2221](/regulation/aaa111) limits it."
    );
  });

  it("does not link a mention when the line already links that section", () => {
    const text = "MCL 333.2221 sets it ([MCL 333.2221](/regulation/aaa111)).";
    assert.equal(linkMclReferences(text, DOCS), text);
  });

  it("still links each different section in the same line", () => {
    assert.equal(
      linkMclReferences("MCL 333.2221 and MCL 333.2301, then MCL 333.2221 again.", DOCS),
      "[MCL 333.2221](/regulation/aaa111) and [MCL 333.2301](/regulation/aaa301), then MCL 333.2221 again."
    );
  });

  it("leaves code alone across lines", () => {
    const text = "```\nMCL 333.2221\n```\nMCL 333.2221 here.";
    assert.equal(linkMclReferences(text, DOCS), "```\nMCL 333.2221\n```\n[MCL 333.2221](/regulation/aaa111) here.");
  });

  it("keeps a link whose label runs onto the next line whole", () => {
    const text = "[MCL 333.2221\n(Public Health Code)](/regulation/aaa111) applies.";
    assert.equal(linkMclReferences(text, DOCS), text);
  });

  it("counts a line with inline code as one line", () => {
    assert.equal(
      linkMclReferences("MCL 333.2221 sets `x` and MCL 333.2221 again.", DOCS),
      "[MCL 333.2221](/regulation/aaa111) sets `x` and MCL 333.2221 again."
    );
    const linked = "MCL 333.2221 `x` ([MCL 333.2221](/regulation/aaa111)).";
    assert.equal(linkMclReferences(linked, DOCS), linked);
  });
});

