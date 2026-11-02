import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { formatCourtOpinionText, isCourtOpinionDocument } from "./formatCourtOpinion.ts";

// Stored text keeps "\n \n" between inline elements (italic case names, page
// markers) and "\n \n \n" between paragraphs. "⏎" stands for "\n" below.
const stored = (text: string) => text.split("⏎").join("\n");

const paragraphs = (markdown: string) => markdown.split("\n\n");

describe("isCourtOpinionDocument", () => {
  it("matches the display source and the document type", () => {
    assert.equal(isCourtOpinionDocument({ source: "Michigan Court Opinions" }), true);
    assert.equal(isCourtOpinionDocument({ document_type: "court_opinion" }), true);
    assert.equal(isCourtOpinionDocument({ source: "Michigan Compiled Laws" }), false);
    assert.equal(isCourtOpinionDocument(null), false);
  });
});

describe("Miller v. Michigan State Apple Commission (1941, html_with_citations)", () => {
  const raw = stored(
    "have not usually been called⏎ ⏎ *253⏎ ⏎ such. They are held to be taxes upon privileges or civil rights held and exercised by sanction of law.”⏎ ⏎ Union Trust Co.⏎ ⏎ v.⏎ ⏎ Wayne Probate Judge,⏎ ⏎ 125 Mich. 487, 492 .⏎ ⏎ ⏎ Appellees state:⏎ ⏎ ⏎ “We might well ask."
  );

  it("keeps a page marker inside its sentence", () => {
    const out = formatCourtOpinionText(raw);
    assert.ok(out.includes("have not usually been called \\*253 such. They are held"), out);
  });

  it("joins case names and citations that the source split into fragments", () => {
    const out = formatCourtOpinionText(raw);
    assert.ok(out.includes("Union Trust Co. v. Wayne Probate Judge, 125 Mich. 487, 492."), out);
  });

  it("keeps the real paragraph breaks", () => {
    assert.equal(paragraphs(formatCourtOpinionText(raw)).length, 3);
  });

  it("keeps a reporter citation on one line and tidies the stray spaces", () => {
    const out = formatCourtOpinionText(
      stored(
        "In re McPherson,⏎ ⏎ 104 N. Y. 306 ( 10 N. E. 685 , 58 Am. Rep. 502 ); 1 Desty, Taxation, p. 316. These are not taxes."
      )
    );
    assert.equal(
      out,
      "In re McPherson, 104 N. Y. 306 (10 N. E. 685, 58 Am. Rep. 502); 1 Desty, Taxation, p. 316. These are not taxes."
    );
  });

  it("does not split after an abbreviation followed by a capital letter", () => {
    assert.equal(paragraphs(formatCourtOpinionText("96 N. Y. 387; 12 Mass. 252; 4 Am. Rep. 400.")).length, 1);
  });
});

describe("McCormick v. Carrier (2010, plain_text from PDF)", () => {
  const raw = stored(
    "       1⏎          The only defendant remaining at this point in the case is GM’s indemnitor,⏎Allied Automotive Group, Inc, because the parties have stipulated the release of the other⏎original defendants.⏎       2⏎         The medial malleolus is the bony prominence that protrudes from the medial side⏎of the ankle. Stedman’s Medical Dictionary (26th ed).⏎⏎⏎⏎                                             2⏎\f       At defendant’s request, plaintiff underwent a medical evaluation with Dr. Paul⏎⏎Drouillard in November 2005. He indicated that plaintiff could return to work but was⏎⏎restricted from prolonged standing or walking.⏎⏎       Beginning on January 16, 2006, plaintiff returned to work as a medium truck⏎⏎loader for several days."
  );

  it("joins wrapped lines and starts a paragraph at each indented line", () => {
    const out = paragraphs(formatCourtOpinionText(raw));
    assert.equal(
      out[out.length - 2],
      "At defendant’s request, plaintiff underwent a medical evaluation with Dr. Paul Drouillard in November 2005. He indicated that plaintiff could return to work but was restricted from prolonged standing or walking."
    );
    assert.equal(
      out[out.length - 1],
      "Beginning on January 16, 2006, plaintiff returned to work as a medium truck loader for several days."
    );
  });

  it("keeps each footnote as its own paragraph, led by its number", () => {
    const out = paragraphs(formatCourtOpinionText(raw));
    assert.ok(out[0].startsWith("1 The only defendant remaining"), out[0]);
    assert.ok(out[1].startsWith("2 The medial malleolus"), out[1]);
  });

  it("drops the page number that sits between pages", () => {
    const out = formatCourtOpinionText(raw);
    assert.ok(!/ 2 At defendant/.test(out) && !out.includes("\n\n2\n\n"), out);
  });
});

describe("a footnote that interrupts a paragraph at a page break (McCormick v. Carrier, 2010)", () => {
  it("keeps the footnote apart from the text that resumes on the next page", () => {
    const raw =
      "       In May 2006, Dr. Drouillard examined plaintiff again and reported that plaintiff\n\n" +
      "could return to work. Dr. Drouillard’s report stated that plaintiff complained of ankle and\n\n\n" +
      "       3\n         Plaintiff had a pre-existing back and shoulder injury that is unrelated to the\n" +
      "incident in this case.\n\n\n\n                                              3\n\f" +
      "foot pain, but the doctor found “no objective abnormality to correspond with his\n\n" +
      "subjective complaints.”\n";
    assert.deepEqual(paragraphs(formatCourtOpinionText(raw)), [
      "In May 2006, Dr. Drouillard examined plaintiff again and reported that plaintiff could return to work. Dr. Drouillard’s report stated that plaintiff complained of ankle and",
      "3 Plaintiff had a pre-existing back and shoulder injury that is unrelated to the incident in this case.",
      "foot pain, but the doctor found “no objective abnormality to correspond with his subjective complaints.”",
    ]);
  });
});

describe("Apex Laboratories v. Detroit (2020, Court of Appeals plain_text)", () => {
  const raw = stored(
    "dissenting).  The dissenting Justices would have adhered to the doctrine of stare decisis and left⏎it to Congress.⏎⏎⏎                                                -3-⏎\fthe development of Commerce Clause jurisprudence through Quill, found that the physical⏎presence rule did not reflect the “economic reality” of 21st century internet sellers.⏎The Court in Wayfair⏎concluded that⏎⏎       Quill is flawed on its own terms. First, the physical presence rule is not a⏎       necessary interpretation of the requirement that a state tax must be “applied to an⏎       activity with a substantial nexus with the taxing State.” Complete Auto, 430 US,⏎       at 279."
  );

  it("removes the dashed page number and starts a paragraph where the text resumes after it", () => {
    const out = paragraphs(formatCourtOpinionText(raw));
    assert.ok(!out.join("\n").includes("-3-"), out.join("\n"));
    assert.ok(out[0].endsWith("left it to Congress."), out[0]);
    assert.ok(out[1].startsWith("the development of Commerce Clause"), out[1]);
  });

  it("keeps an indented block quotation as one paragraph", () => {
    const out = paragraphs(formatCourtOpinionText(raw));
    assert.equal(
      out[out.length - 1],
      "Quill is flawed on its own terms. First, the physical presence rule is not a necessary interpretation of the requirement that a state tax must be “applied to an activity with a substantial nexus with the taxing State.” Complete Auto, 430 US, at 279."
    );
  });
});

describe("People v. Carlisle (1970s, Court of Appeals html_with_citations)", () => {
  // One line per paragraph, and the page marker and bracketed note stay in the line.
  const raw =
    "In other words, the court considered this confession to provide a substantial basis for the acceptance of her plea, and the motion to withdraw the plea was denied on those grounds by the successor judge. \n" +
    "The trial court exhaustively questioned the defendant as to her unequivocal desire to plead guilty. It did not pursue the apparent intention and willingness of the defendant to discuss the circumstances *684 behind her plea. [2] The court did comply minimally with GCR 1963, 785.3(2), as to the plea being freely made. \n" +
    "The recent case of People v. Bartlett (1969), 17 Mich App 205 , is support for this holding that a guilty plea is properly taken when the court carefully inquires into the facts, and that is the rule we apply here. \n";

  it("starts a paragraph at each line, since a line is a paragraph in this text", () => {
    const out = paragraphs(formatCourtOpinionText(raw));
    assert.equal(out.length, 3);
    assert.ok(out[1].includes("circumstances \\*684 behind her plea. \\[2\\] The court did comply"), out[1]);
    assert.ok(out[2].startsWith("The recent case of People v. Bartlett (1969), 17 Mich App 205, is support"), out[2]);
  });
});

describe("a short per curiam opinion in the same one-line-per-paragraph shape", () => {
  // No line is long, but every line ends with a space, as in the 1970s text above.
  const raw =
    "[Lead opinion]\nPer Curiam. \n This case is ruled by McKeller v. Township of Monitor, 78 Mich 3 . \n Judgment affirmed. \n";

  it("starts a paragraph at each line, though no line is long", () => {
    assert.deepEqual(paragraphs(formatCourtOpinionText(raw)), [
      "\\[Lead opinion\\]",
      "Per Curiam.",
      "This case is ruled by McKeller v. Township of Monitor, 78 Mich 3.",
      "Judgment affirmed.",
    ]);
  });
});

describe("paragraph breaks in HTML-derived text with padded blank lines", () => {
  it("keeps each line of a ledger apart (Melody v. Melody, 1929)", () => {
    const out = paragraphs(
      formatCourtOpinionText(
        stored(
          "resume:⏎ ⏎ ⏎ “James .. 17.200.00⏎ ⏎ ⏎ Jno..... 17.200.00⏎ ⏎ ⏎ Geo..... 2,000.00⏎ ⏎ ⏎ Blanch . 300.00”⏎ ⏎ ⏎ It is admitted that “Jno. Bea.” is defendant John Beaubien."
        )
      )
    );
    assert.deepEqual(out, [
      "resume:",
      "“James .. 17.200.00",
      "Jno..... 17.200.00",
      "Geo..... 2,000.00",
      "Blanch . 300.00”",
      "It is admitted that “Jno. Bea.” is defendant John Beaubien.",
    ]);
  });

  it("starts a paragraph at a page marker that follows a paragraph, and keeps a section numeral with it (Grievance Administrator v. Floyd, 1994)", () => {
    const out = paragraphs(
      formatCourtOpinionText(
        stored(
          "Was he bound by the notice obligations found in MCR 9.119?⏎ ⏎ 1⏎ ⏎ Perhaps believing that its strictures were inapplicable to him, Mr. Floyd did not comply with MCR 9.119._⏎ ⏎ ⏎ ⏎ *424⏎ ⏎ The present case began when the Grievance Administrator filed a complaint.⏎ ⏎ ⏎ ⏎ *425⏎ ⏎ ii⏎ ⏎ ⏎ In its opinion, the board characterized an automatic suspension."
        )
      )
    );
    assert.deepEqual(out, [
      "Was he bound by the notice obligations found in MCR 9.119? 1 Perhaps believing that its strictures were inapplicable to him, Mr. Floyd did not comply with MCR 9.119.\\_",
      "\\*424 The present case began when the Grievance Administrator filed a complaint.",
      "\\*425 ii",
      "In its opinion, the board characterized an automatic suspension.",
    ]);
  });
});

describe("footnotes in HTML-derived text (Grievance Administrator v. Floyd, 1994)", () => {
  it("leads each footnote with its number, and leaves a reference in the body inline", () => {
    const out = paragraphs(
      formatCourtOpinionText(
        stored(
          "Was he bound by the notice obligations found in MCR 9.119?⏎ ⏎ 1⏎ ⏎ Perhaps believing that its strictures were inapplicable to him, he did not comply.⏎ ⏎ ⏎ Cavanagh, C.J., concurred.⏎ ⏎⏎ ⏎ ⏎ 1⏎ ⏎ ⏎ For example, MCR 9.119(A) and (B) provide:⏎ ⏎ ⏎ ⏎ 2⏎ ⏎ ⏎ When Mr. Floyd failed to answer the complaint promptly, he was defaulted.⏎ ⏎ ⏎ ⏎ 3⏎ ⏎ ⏎ The panel had denied an oral motion to set aside the defaults."
        )
      )
    );
    assert.deepEqual(out, [
      "Was he bound by the notice obligations found in MCR 9.119? 1 Perhaps believing that its strictures were inapplicable to him, he did not comply.",
      "Cavanagh, C.J., concurred.",
      "1 For example, MCR 9.119(A) and (B) provide:",
      "2 When Mr. Floyd failed to answer the complaint promptly, he was defaulted.",
      "3 The panel had denied an oral motion to set aside the defaults.",
    ]);
  });
});

describe("single-spaced PDF text, where a blank line is a paragraph break", () => {
  it("starts the paragraph after a block quotation and its list (Davis v. Secretary of State, 2020)", () => {
    const raw =
      "       I concur with the majority’s well-written opinion in all respects except for the analysis\n" +
      "regarding MCL 168.759(3). In my view, a textual plain reading of the statute precludes defendant\n" +
      "from distributing absentee voter ballot applications.\n\n" +
      "       As the majority notes, MCL 168.759(3) provides:\n\n" +
      "               An application for an absent voter ballot under this section may be made in\n" +
      "       any of the following ways:\n\n" +
      "       (a) By a written request signed by the voter.\n\n" +
      "       (b) On an absent voter ballot application form provided for that purpose by the clerk\n" +
      "       of the city or township.\n\n" +
      "       (c) On a federal postcard application. [Emphasis added.]\n\n" +
      "Nowhere in these three provisions is defendant empowered to distribute, in an unsolicited manner,\n" +
      "absentee ballot applications. Under the plain language of MCL 168.759(3)(b), the Legislature\n" +
      "explicitly gave only local clerks the power.\n";
    assert.deepEqual(paragraphs(formatCourtOpinionText(raw)).slice(1), [
      "As the majority notes, MCL 168.759(3) provides:",
      "An application for an absent voter ballot under this section may be made in any of the following ways:",
      "(a) By a written request signed by the voter.",
      "(b) On an absent voter ballot application form provided for that purpose by the clerk of the city or township.",
      "(c) On a federal postcard application. \\[Emphasis added.\\]",
      "Nowhere in these three provisions is defendant empowered to distribute, in an unsolicited manner, absentee ballot applications. Under the plain language of MCL 168.759(3)(b), the Legislature explicitly gave only local clerks the power.",
    ]);
  });

  it("starts a paragraph at the top of a page after a sentence end (People v. Butler, 2024)", () => {
    const raw =
      "                 Karl D. Butler was charged in the Kalamazoo Circuit Court with five counts of first-degree\n" +
      "      criminal sexual conduct and one count of first-degree home invasion that arose from an alleged\n" +
      "      sexual assault on the complainant, KQ, in 2009.\n\n" +
      "              In a unanimous per curiam opinion, the Supreme Court, in lieu of granting leave to appeal,\n" +
      "      held:\n\f        MCL 750.520j generally excludes evidence of a rape victim’s prior sexual conduct with\n" +
      "others as well as the rape victim’s sexual reputation.\n\n" +
      "       Vacated and remanded.\n";
    assert.deepEqual(paragraphs(formatCourtOpinionText(raw)).slice(1), [
      "In a unanimous per curiam opinion, the Supreme Court, in lieu of granting leave to appeal, held:",
      "MCL 750.520j generally excludes evidence of a rape victim’s prior sexual conduct with others as well as the rape victim’s sexual reputation.",
      "Vacated and remanded.",
    ]);
  });
});

describe("numbered holdings (Attorney General v. Clarke, 2011)", () => {
  it("starts a paragraph at each (1), (2), (3) and joins its wrapped lines", () => {
    const raw =
      "       We conclude the following:\n\n" +
      "       (1) A judicial vacancy “shall be filled by appointment by the governor.” Const\n\n" +
      "1963, art 6, § 23.\n\n" +
      "       (2) The resignation of Judge KRAUSE created a vacancy on the 54-A District\n\n" +
      "Court. Id. (“A vacancy shall occur . . . in the district court by . . . resignation . . . .”).\n\n" +
      "       (3) “The person appointed by the governor shall hold office until 12 noon of the\n\n" +
      "first day of January.\n";
    assert.deepEqual(paragraphs(formatCourtOpinionText(raw)), [
      "We conclude the following:",
      "(1) A judicial vacancy “shall be filled by appointment by the governor.” Const 1963, art 6, § 23.",
      "(2) The resignation of Judge KRAUSE created a vacancy on the 54-A District Court. Id. (“A vacancy shall occur . . . in the district court by . . . resignation . . . .”).",
      "(3) “The person appointed by the governor shall hold office until 12 noon of the first day of January.",
    ]);
  });
});

describe("spacing", () => {
  it("leaves an ellipsis after a citation alone", () => {
    assert.equal(
      formatCourtOpinionText("See Smith v Jones, 12 Mich 3 (2005) . . . and the cases that follow ."),
      "See Smith v Jones, 12 Mich 3 (2005) . . . and the cases that follow ."
    );
  });
});

describe("review fixes", () => {
  it("starts a paragraph at each blank line when every line is a whole paragraph", () => {
    assert.deepEqual(paragraphs(formatCourtOpinionText("Short para one.\n\nShort para two.\n\nShort para three.")), [
      "Short para one.",
      "Short para two.",
      "Short para three.",
    ]);
    // The 112 HTML-derived opinions in neither other shape look like this.
    assert.deepEqual(
      paragraphs(
        formatCourtOpinionText(
          "[Lead opinion]\n\nThe Court orders that a special panel shall not be convened pursuant to MCR 7.215C J) to resolve a conflict between this case and Bazzi v Sentinel Ins Co, 315 Mich App 763 ; 891 NW2d 13 (2016) (Docket No. 320518)."
        )
      ),
      [
        "\\[Lead opinion\\]",
        "The Court orders that a special panel shall not be convened pursuant to MCR 7.215C J) to resolve a conflict between this case and Bazzi v Sentinel Ins Co, 315 Mich App 763; 891 NW2d 13 (2016) (Docket No. 320518).",
      ]
    );
  });

  it("keeps a deeply indented block quotation as one paragraph", () => {
    const raw =
      "The statute provides:\n\n" +
      "             A person who violates this section is guilty of a felony\n" +
      "             punishable by imprisonment for not more than 5 years or a\n" +
      "             fine of not more than $10,000, or both.\n\n" +
      "We agree.";
    assert.deepEqual(paragraphs(formatCourtOpinionText(raw)), [
      "The statute provides:",
      "A person who violates this section is guilty of a felony punishable by imprisonment for not more than 5 years or a fine of not more than $10,000, or both.",
      "We agree.",
    ]);
  });

  it("starts the last list item after '; and'", () => {
    const raw = "       The statute requires:\n(a) the first thing;\n(b) the second thing; and\n(c) the third thing.";
    assert.deepEqual(paragraphs(formatCourtOpinionText(raw)), [
      "The statute requires:",
      "(a) the first thing;",
      "(b) the second thing; and",
      "(c) the third thing.",
    ]);
  });

  it("starts a paragraph at every line of a one-paragraph-per-line opinion, punctuated or not", () => {
    const raw =
      "We affirm the trial court in all respects and remand for entry of judgment consistent with this opinion and we do not retain it. \n" +
      "We do not retain jurisdiction \n/s/ Jane Doe \n/s/ John Roe \n";
    assert.deepEqual(paragraphs(formatCourtOpinionText(raw)), [
      "We affirm the trial court in all respects and remand for entry of judgment consistent with this opinion and we do not retain it.",
      "We do not retain jurisdiction",
      "/s/ Jane Doe",
      "/s/ John Roe",
    ]);
  });

  it("keeps a paragraph break that follows a page marker", () => {
    assert.deepEqual(
      paragraphs(formatCourtOpinionText("The judgment is affirmed.\n \n*253\n \n \n We next consider the second issue.")),
      ["The judgment is affirmed. \\*253", "We next consider the second issue."]
    );
  });

  it("leaves capitals inside a sentence in the sentence", () => {
    assert.equal(formatCourtOpinionText("the statute does\n \nNOT\n \napply here."), "the statute does NOT apply here.");
    assert.equal(
      formatCourtOpinionText("       The defendant was charged under the\nMICHIGAN PENAL CODE\nwith a felony."),
      "The defendant was charged under the MICHIGAN PENAL CODE with a felony."
    );
  });

  it("keeps a centered number that is not next to a page break", () => {
    assert.equal(
      formatCourtOpinionText("The table shows the totals for\n                    1995\nand the following years."),
      "The table shows the totals for 1995 and the following years."
    );
  });

  it("keeps each party name of a caption on its own line (Attorney General v. Clarke, 2011)", () => {
    const raw =
      " ATTORNEY GENERAL,\n\n               Plaintiff,\n\n v                                                             No. 142550\n\n" +
      " HUGH CLARKE,\n\n               Defendant.\n\n\n BEFORE THE ENTIRE BENCH\n\n PER CURIAM.\n\n\n" +
      "       Defendant, Judge Hugh Clarke, was appointed to the 54-A District Court by\n\n" +
      " former Governor Jennifer Granholm. The Attorney General claims that defendant is not\n\n" +
      " entitled to hold office beyond January 1, 2011, and brought this quo warranto action to\n\n" +
      " oust defendant.\n";
    assert.deepEqual(paragraphs(formatCourtOpinionText(raw)), [
      "ATTORNEY GENERAL,",
      "Plaintiff, v No. 142550",
      "HUGH CLARKE,",
      "Defendant.",
      "BEFORE THE ENTIRE BENCH",
      "PER CURIAM.",
      "Defendant, Judge Hugh Clarke, was appointed to the 54-A District Court by former Governor Jennifer Granholm. The Attorney General claims that defendant is not entitled to hold office beyond January 1, 2011, and brought this quo warranto action to oust defendant.",
    ]);
  });

  it("still sets a heading in capitals apart after a sentence", () => {
    const raw =
      "court for proceedings consistent with this opinion.\n\n                            I. FACTS AND PROCEEDINGS\n\n       This case arises out of an injury.";
    assert.deepEqual(paragraphs(formatCourtOpinionText(raw)), [
      "court for proceedings consistent with this opinion.",
      "I. FACTS AND PROCEEDINGS",
      "This case arises out of an injury.",
    ]);
  });
});

describe("block quotations inside a full opinion (PR review)", () => {
  // The body text sets the right edge at column 96; the quote's first line then
  // ends at 83, which a heading check on its own would take for a centered line.
  it("keeps a statute quotation one paragraph (People v. Seadorf, Court of Appeals, 2017)", () => {
    const raw =
      "        When a “defendant pleads guilty, the court, by questioning the defendant, must establish\n" +
      "support for a finding that the defendant is guilty of the offense charged or the offense to which\n" +
      "the defendant is pleading. MCR 6.302(D)(1). “The court may not accept a plea of guilty . . .\n" +
      "unless it is convinced that the plea is understanding, voluntary, and accurate.” MCR 6.302(A).\n\n" +
      "       Defendant claims he was only guilty of violating MCL 750.145c(4), which states:\n\n" +
      "               A person who knowingly possesses or knowingly seeks and accesses any\n" +
      "       child sexually abusive material is guilty of a felony punishable by imprisonment\n" +
      "       for not more than 4 years or a fine of not more than $10,000.00, or both, if that\n" +
      "       person knows, has reason to know, or should reasonably be expected to know the\n" +
      "       child is a child or that the child sexually abusive material includes a child or that\n" +
      "       the depiction constituting the child sexually abusive material appears to include a\n" +
      "       child, or that person has not taken reasonable precautions to determine the age of\n" +
      "       the child.\n\n" +
      "Defendant believes that his guilty plea was not accurate or appropriate because he only\n" +
      "downloaded image files for personal use; therefore, he should not be found guilty of the 20-year\n" +
      "felony for child sexually abusive activity because there was no sufficient factual basis to support\n" +
      "his guilty plea.\n";
    const out = paragraphs(formatCourtOpinionText(raw));
    assert.equal(out.length, 4, out.join("\n---\n"));
    assert.equal(out[1], "Defendant claims he was only guilty of violating MCL 750.145c(4), which states:");
    assert.ok(
      out[2].startsWith("A person who knowingly possesses or knowingly seeks and accesses any child sexually abusive material is guilty"),
      out[2]
    );
    assert.ok(out[2].endsWith("to determine the age of the child."), out[2]);
    assert.ok(out[3].startsWith("Defendant believes that his guilty plea"), out[3]);
  });

  it("keeps a quotation from a double-spaced opinion one paragraph (Studier v. Retirement Board, Supreme Court, 2005)", () => {
    const raw =
      "        The Michigan Public School Employees’ Retirement Board\n\n" +
      "(board)       began     providing       a    health      care   plan     for   public\n\n" +
      "school retirees in 1975 pursuant to amendments made by 1974\n\n" +
      "PA 244 to the former Public School Employees Retirement\n\n" +
      "Act, 1945 PA 136, which was the predecessor of the current\n\n" +
      "Public School Employees Retirement Act, 1980 PA 300, MCL\n\n" +
      "38.1301 et seq.           Since that time, participants in the plan\n\n" +
      "have     been      required    to      pay    deductibles        and     copays    for\n\n" +
      "prescription drugs, and the amounts of the deductibles and\n\n" +
      "for prescription drugs.                 The Court of Appeals succinctly\n\n" +
      "summarized those amendments as follows:\n\n" +
      "             The    amendments   modified    the   plan’s\n" +
      "        prescription drug copayment structure and out-of-\n" +
      "        pocket maximum for prescription drugs effective\n" +
      "        April 1, 2000, and also implemented a formulary\n\n";
    const out = paragraphs(formatCourtOpinionText(raw));
    assert.equal(
      out[out.length - 1],
      "The amendments modified the plan’s prescription drug copayment structure and out-of- pocket maximum for prescription drugs effective April 1, 2000, and also implemented a formulary"
    );
    assert.equal(out[out.length - 2].endsWith("summarized those amendments as follows:"), true);
  });

  it("keeps a quotation whose lines all share one indent one paragraph", () => {
    const raw =
      "       The statute at issue is the product of a long legislative process, and its wording matters here:\n\n" +
      "                A person who knowingly possesses or knowingly seeks and accesses\n" +
      "                any child sexually abusive material is guilty of a felony punishable\n" +
      "                by imprisonment for not more than 4 years, or both.\n\n" +
      "       We agree.\n";
    assert.deepEqual(paragraphs(formatCourtOpinionText(raw)), [
      "The statute at issue is the product of a long legislative process, and its wording matters here:",
      "A person who knowingly possesses or knowingly seeks and accesses any child sexually abusive material is guilty of a felony punishable by imprisonment for not more than 4 years, or both.",
      "We agree.",
    ]);
  });

  it("still sets a centered caption apart from the text under it", () => {
    const raw =
      "        When a “defendant pleads guilty, the court, by questioning the defendant, must establish\n\n" +
      "support for a finding that the defendant is guilty of the offense charged or the offense to which\n\n" +
      "                           Standard of Review\n\n" +
      "       We review the question de novo.\n";
    assert.deepEqual(paragraphs(formatCourtOpinionText(raw)).slice(-2), ["Standard of Review", "We review the question de novo."]);
  });
});

describe("a one-paragraph-per-line opinion with a few padded blank lines", () => {
  // McDonald v. Bewick, 43 Mich. 438 (1880): two "\n \n" inside a quoted letter must
  // not make the whole opinion count as fragmented and glue its paragraphs together.
  const raw =
    "[Lead opinion — Campbell]\n\nCampbell, J. \n" +
    " McDonald sued defendants on an alleged agreement made by them to become personally responsible for the payment of all men employed under one Kennedy in getting out logs. The writing under which he sues was as follows: \n" +
    " “Alpena, Mich., May 10,1878. \n \n" +
    " Mr. D, A. Kennedy, Wilson Township, Mich.: \n \n" +
    " I am told that there are some fears expressed by some of your men that they will not get their pay. You may say to them all, and show them or any of them that we here agree to pay every man you have in your employ, to the last dollar that may be due him for labor, that stays by you until you put in your logs. \n" +
    " Bewick, Comstock & Co.” \n" +
    " McDonald was not in the employ of Kennedy when this letter was written, but was afterwards employed by him. The court below charged that no cause of action was made out, and these questions do not become very important. \n" +
    " *439 At the time this letter was written, as appears from the letter itself as tfell as from other proofs, Kennedy had a number of men in his employ who were unwilling to trust to him personally for pay, and threatened to leave him. \n" +
    " There is no error in the record, and the judgment must be affirmed with costs. \n" +
    " The other Justices concurred.";

  it("keeps every line its own paragraph", () => {
    const out = paragraphs(formatCourtOpinionText(raw));
    assert.equal(out.length, 11, out.join("\n---\n"));
    assert.equal(out[1], "Campbell, J.");
    assert.ok(out[2].startsWith("McDonald sued defendants"), out[2]);
    assert.equal(out[3], "“Alpena, Mich., May 10,1878.");
    assert.equal(out[4], "Mr. D, A. Kennedy, Wilson Township, Mich.:");
    assert.equal(out[6], "Bewick, Comstock & Co.”");
    assert.ok(out[8].startsWith("\\*439 At the time this letter was written"), out[8]);
    assert.equal(out[10], "The other Justices concurred.");
  });
});

describe("page numbers at the end of the text (PR review)", () => {
  const tail = (number: string, indent = 49) =>
    `The opinion text ends here.\n\n\n${" ".repeat(indent)}${number}`;

  it("drops the page number the last page ends with", () => {
    assert.equal(formatCourtOpinionText(tail("4")), "The opinion text ends here.");
  });

  it("keeps a number of four digits, which is a year or an amount and not a page", () => {
    assert.equal(formatCourtOpinionText(tail("1995")), "The opinion text ends here.\n\n1995");
  });

  it("keeps a number that is not indented as far as a page number", () => {
    // Real page numbers are centered or flush right; 20 columns is the line between.
    assert.equal(formatCourtOpinionText(tail("23", 19)), "The opinion text ends here.\n\n23");
    assert.equal(formatCourtOpinionText(tail("23", 20)), "The opinion text ends here.");
  });
});

describe("structure", () => {
  it("keeps a heading on its own line", () => {
    const out = paragraphs(
      formatCourtOpinionText("The facts are undisputed.\n\n   I. BACKGROUND\n\n       Plaintiff sued in 2005.")
    );
    assert.deepEqual(out, ["The facts are undisputed.", "I. BACKGROUND", "Plaintiff sued in 2005."]);
  });

  it("escapes markdown characters so the text shows as written", () => {
    assert.equal(formatCourtOpinionText("*253 and a_b"), "\\*253 and a\\_b");
  });

  it("leaves the \"No content available\" placeholder as it is", () => {
    assert.equal(formatCourtOpinionText("No content available"), "No content available");
  });

  it("returns an empty string for empty text", () => {
    assert.equal(formatCourtOpinionText(""), "");
    assert.equal(formatCourtOpinionText(null), "");
  });
});
