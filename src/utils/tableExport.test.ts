import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  cellText,
  columnName,
  csvField,
  identifierColumns,
  isIdentifierHeader,
  layoutCells,
  padRows,
  parseNumericCell,
  tableFileName,
  toCsv,
  xlsxParts,
} from "./tableExport.ts";

describe("cellText", () => {
  it("collapses spaces and keeps a cell's line breaks", () => {
    assert.equal(cellText("  MCL\u00a0 206.30 \n"), "MCL 206.30");
    assert.equal(cellText("Line one\n\n  Line two "), "Line one\nLine two");
    assert.equal(cellText("   "), "");
  });
});

describe("padRows", () => {
  it("pads short rows so the columns line up", () => {
    assert.deepEqual(padRows([["a", "b", "c"], ["d"]]), [
      ["a", "b", "c"],
      ["d", "", ""],
    ]);
    assert.deepEqual(padRows([]), []);
  });
});

describe("layoutCells", () => {
  const cell = (text: string, colSpan = 1, rowSpan = 1) => ({ text, colSpan, rowSpan });

  it("keeps the columns after a merged header in place", () => {
    assert.deepEqual(
      layoutCells([
        [cell("FY2025", 2), cell("Total")],
        [cell("A"), cell("B"), cell("C")],
      ]),
      [
        ["FY2025", "", "Total"],
        ["A", "B", "C"],
      ]
    );
  });

  it("leaves a row-spanning cell's slots blank in the rows below", () => {
    assert.deepEqual(
      layoutCells([
        [cell("Dept", 1, 2), cell("2024"), cell("2025")],
        [cell("1"), cell("2")],
        [cell("Other"), cell("3"), cell("4")],
      ]),
      [
        ["Dept", "2024", "2025"],
        ["", "1", "2"],
        ["Other", "3", "4"],
      ]
    );
  });

  it("treats a missing, zero or oversized span as fitting the table", () => {
    assert.deepEqual(layoutCells([[cell("a", 0, 0), cell("b", 1, 5)]]), [["a", "b"]]);
  });
});

describe("csvField", () => {
  it("quotes commas, quotes and line breaks", () => {
    assert.equal(csvField("plain"), "plain");
    assert.equal(csvField("1,234"), '"1,234"');
    assert.equal(csvField('Act "A"'), '"Act ""A"""');
    assert.equal(csvField("two\nlines"), '"two\nlines"');
  });

  it("keeps a formula from running, but not a number", () => {
    assert.equal(csvField("=HYPERLINK(\"x\")"), "\"'=HYPERLINK(\"\"x\"\")\"");
    assert.equal(csvField("@SUM(A1)"), "'@SUM(A1)");
    assert.equal(csvField("+cmd"), "'+cmd");
    assert.equal(csvField("-5"), "-5");
    assert.equal(csvField("-1,234.5"), '"-1,234.5"');
    assert.equal(csvField("+3.5%"), "+3.5%");
    assert.equal(csvField("-$45.10"), "-$45.10");
    // A lone dash is an empty-cell marker, not a formula.
    assert.equal(csvField("-"), "-");
  });
});

describe("toCsv", () => {
  it("writes a byte order mark and CRLF lines, so Excel reads UTF-8", () => {
    const csv = toCsv([
      ["Section", "Note"],
      ["§ 206.30", "Tax — income"],
    ]);
    assert.equal(csv, "\uFEFFSection,Note\r\n§ 206.30,Tax — income\r\n");
  });
});

describe("parseNumericCell", () => {
  it("reads numbers in the format they are shown", () => {
    assert.deepEqual(parseNumericCell("42"), { value: 42, format: null });
    assert.deepEqual(parseNumericCell("2025"), { value: 2025, format: null });
    assert.deepEqual(parseNumericCell("3.25"), { value: 3.25, format: "0.00" });
    assert.deepEqual(parseNumericCell("1,234,567"), { value: 1234567, format: "#,##0" });
    assert.deepEqual(parseNumericCell("-1,234.50"), { value: -1234.5, format: "#,##0.00" });
    assert.deepEqual(parseNumericCell("$1,200"), { value: 1200, format: '"$"#,##0' });
    assert.deepEqual(parseNumericCell("-$45.10"), { value: -45.1, format: '"$"0.00' });
    assert.deepEqual(parseNumericCell("12%"), { value: 0.12, format: "0%" });
    assert.deepEqual(parseNumericCell("4.5%"), { value: 0.045, format: "0.0%" });
    assert.deepEqual(parseNumericCell("1,200%"), { value: 12, format: "#,##0%" });
  });

  it("leaves codes, ids and words as text", () => {
    assert.equal(parseNumericCell("01234"), null);
    assert.equal(parseNumericCell("1234567890123456"), null);
    assert.equal(parseNumericCell("206.30a"), null);
    assert.equal(parseNumericCell("HB 4410"), null);
    assert.equal(parseNumericCell("$1.2 billion"), null);
    assert.equal(parseNumericCell("1,23"), null);
    assert.equal(parseNumericCell(""), null);
  });
});

describe("columnName", () => {
  it("names columns as Excel does", () => {
    assert.equal(columnName(0), "A");
    assert.equal(columnName(25), "Z");
    assert.equal(columnName(26), "AA");
    assert.equal(columnName(701), "ZZ");
    assert.equal(columnName(702), "AAA");
  });
});

describe("identifierColumns", () => {
  it("keeps section, citation and id columns as text, by header", () => {
    const header = [
      "Section Number", "MCL", "§", "Citation", "Rule", "Bill number", "Public Act No.", "ID", "Employee ID",
      "MCL section", "Sections", "Docket #", "Zip code",
      "Cost ($ millions)", "Bills passed", "Number of employees", "Impact", "Year",
      "Citations issued", "Number of rules", "Sections amended", "Dockets filed", "Bill count",
    ];
    assert.deepEqual(
      [...identifierColumns([header])].sort((a, b) => a - b),
      [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]
    );
  });

  it("reads short and combined section headers as identifiers", () => {
    for (const header of ["MCL Sec.", "Sec.", "Secs.", "Section(s)", "Statute/Section", "§§"]) {
      assert.equal(isIdentifierHeader(header), true, header);
    }
  });

  it("does not turn a number column into text for one value with a unit", () => {
    assert.deepEqual([...identifierColumns([["Program", "Cost"], ["A", "2.5M"], ["B", "1,200"]])], []);
    assert.deepEqual([...identifierColumns([["Ratio"], ["1.5x"], ["2"], ["3"]])], []);
  });

  it("knows a column of section numbers by most of its values", () => {
    assert.deepEqual([...identifierColumns([["Ref"], ["18.1364"], ["18.1364aa"], ["18.1365"]])], [0]);
    // All plain decimals: numbers, not sections.
    assert.deepEqual([...identifierColumns([["Ref"], ["18.1364"], ["18.1365"]])], []);
  });

  it("reads any other word in the header as a quantity, singular or plural", () => {
    for (const header of ["Citation issued", "Rule adopted", "Bill passed", "Docket filed", "Section amended", "Number", "No."]) {
      assert.equal(isIdentifierHeader(header), false, header);
    }
  });

  it("keeps a column with a lettered section number as text", () => {
    const rows = [["Statute", "Amount"], ["18.1364", "3.5"], ["18.1364a", "4"]];
    assert.deepEqual([...identifierColumns(rows)], [0]);
    assert.deepEqual([...identifierColumns([["Ref"], ["712A.1"]])], [0]);
    assert.deepEqual([...identifierColumns([["Rate"], ["3.25"]])], []);
  });
});

describe("xlsxParts", () => {
  const parts = xlsxParts([
    ["Bill", "Cost", "Share", "Note"],
    ["HB 4410", "$1,200", "12%", "<b>&</b>"],
    ["SB 12", "", "4.5%", "two\nlines"],
  ]);
  const sheet = parts["xl/worksheets/sheet1.xml"];

  it("has the parts a workbook needs", () => {
    assert.deepEqual(Object.keys(parts).sort(), [
      "[Content_Types].xml",
      "_rels/.rels",
      "xl/_rels/workbook.xml.rels",
      "xl/styles.xml",
      "xl/workbook.xml",
      "xl/worksheets/sheet1.xml",
    ]);
  });

  it("writes the header as bold text and keeps it in view", () => {
    assert.match(sheet, /<c r="A1" t="inlineStr" s="1"><is><t xml:space="preserve">Bill<\/t>/);
    assert.match(sheet, /<pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"\/>/);
  });

  it("writes numbers as numbers in their shown format, and text escaped", () => {
    assert.match(sheet, /<c r="B2" s="3"><v>1200<\/v><\/c>/);
    assert.match(sheet, /<c r="C2" s="4"><v>0.12<\/v><\/c>/);
    assert.match(sheet, /<c r="C3" s="5"><v>0.045<\/v><\/c>/);
    assert.match(sheet, /<c r="A2" t="inlineStr"><is><t xml:space="preserve">HB 4410<\/t>/);
    assert.match(sheet, /&lt;b&gt;&amp;&lt;\/b&gt;/);
    // A cell with line breaks wraps.
    assert.match(sheet, /<c r="D3" t="inlineStr" s="2"><is><t xml:space="preserve">two\nlines/);
    // An empty cell is left out.
    assert.doesNotMatch(sheet, /r="B3"/);
    const styles = parts["xl/styles.xml"];
    assert.match(styles, /<numFmt numFmtId="164" formatCode="&quot;\$&quot;#,##0"\/>/);
    assert.match(styles, /<numFmt numFmtId="165" formatCode="0%"\/>/);
    assert.match(styles, /<cellXfs count="6">/);
    assert.match(styles, /<alignment vertical="top" wrapText="1"\/>/);
  });

  it("drops characters XML cannot hold", () => {
    const xml = xlsxParts([["A"], ["bell\u0007 and \ud800 lone"]])["xl/worksheets/sheet1.xml"];
    assert.match(xml, /bell and {2}lone/);
  });

  it("writes a header-only table without a frozen pane", () => {
    const xml = xlsxParts([["Only"]])["xl/worksheets/sheet1.xml"];
    assert.doesNotMatch(xml, /pane/);
  });
});

describe("tableFileName", () => {
  it("names the file by the local date", () => {
    assert.equal(tableFileName("csv", new Date(2026, 10, 18, 23, 59)), "mackinac-table-2026-11-18.csv");
    assert.equal(tableFileName("xlsx", new Date(2026, 0, 5)), "mackinac-table-2026-01-05.xlsx");
  });
});

describe("xlsxParts identifier columns", () => {
  it("writes MCL section numbers as text, so 324.10 stays 324.10", () => {
    const xml = xlsxParts([
      ["Section", "Amount"],
      ["324.10", "1.50"],
    ])["xl/worksheets/sheet1.xml"];
    assert.match(xml, /<c r="A2" t="inlineStr"><is><t xml:space="preserve">324.10<\/t>/);
    assert.match(xml, /<c r="B2" s="3"><v>1.5<\/v><\/c>/);
  });
});
