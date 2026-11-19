/**
 * PIP-290: save a table from an AI answer as a file Excel opens, as CSV or as
 * an .xlsx workbook. The rows are read from the rendered table, so the file
 * holds what the user sees (a link's label, not its URL).
 */

export type TableRows = string[][];
export type TableFileFormat = "csv" | "xlsx";

const XLSX_MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

/**
 * A cell's text as shown: spaces collapsed and trimmed on each line. Line
 * breaks inside a cell (a `<br>`) are kept; the .xlsx wraps such a cell.
 */
export function cellText(text: string): string {
  return text
    .split(/\r?\n/)
    .map((line) => line.replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .join("\n");
}

/** Every row padded to the widest one, so the columns line up in Excel. */
export function padRows(rows: TableRows): TableRows {
  const width = Math.max(0, ...rows.map((row) => row.length));
  return rows.map((row) => [...row, ...Array<string>(width - row.length).fill("")]);
}

/** A table cell as rendered: its text and how many columns and rows it spans. */
export interface TableCell {
  text: string;
  colSpan: number;
  rowSpan: number;
}

/**
 * The cells on a grid, as the browser lays them out: a merged cell's text in
 * its first slot and blanks in the others, so the columns after it stay in
 * place. Chat answers can hold HTML tables with merged cells.
 */
export function layoutCells(rows: TableCell[][]): TableRows {
  const grid: Array<Array<string | undefined>> = [];
  rows.forEach((row, r) => {
    const line = (grid[r] ??= []);
    let c = 0;
    for (const cell of row) {
      while (line[c] !== undefined) c++;
      // rowspan="0" means "to the end"; treated as 1, like a missing span.
      const rowSpan = Math.min(Math.max(1, cell.rowSpan || 1), rows.length - r);
      const colSpan = Math.min(Math.max(1, cell.colSpan || 1), 1000);
      for (let dr = 0; dr < rowSpan; dr++) {
        const target = (grid[r + dr] ??= []);
        for (let dc = 0; dc < colSpan; dc++) target[c + dc] = dr === 0 && dc === 0 ? cell.text : "";
      }
      c += colSpan;
    }
  });
  return padRows(grid.map((row) => Array.from(row, (value) => value ?? "")));
}

/** The header and body rows of a rendered table. */
export function readTableRows(table: HTMLTableElement): TableRows {
  return layoutCells(
    Array.from(table.rows).map((row) =>
      Array.from(row.cells).map((cell) => ({
        // innerText keeps a <br> as a line break; textContent would join the lines.
        text: cellText(cell.innerText ?? cell.textContent ?? ""),
        colSpan: cell.colSpan,
        rowSpan: cell.rowSpan,
      }))
    )
  );
}

// A number as a table shows it: optional sign, optional $, digits (with or
// without thousands commas), optional decimals, optional %.
const NUMERIC = /^([+-])?(\$)?(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d+))?(%)?$/;

/**
 * One CSV field. A cell Excel would run as a formula (it starts with = + - or
 * @ and is not a number) gets a leading apostrophe, so text from a source
 * document cannot execute when the file is opened.
 */
export function csvField(value: string): string {
  let field = value;
  if (field.length > 1 && /^[=+\-@]/.test(field) && !NUMERIC.test(field)) {
    field = `'${field}`;
  }
  return /[",\r\n]/.test(field) ? `"${field.replace(/"/g, '""')}"` : field;
}

/**
 * The rows as CSV: comma-separated, CRLF line ends, with a byte order mark so
 * Excel reads it as UTF-8 ("§" and "—" would otherwise be garbled).
 */
export function toCsv(rows: TableRows): string {
  return `\uFEFF${rows.map((row) => row.map(csvField).join(",")).join("\r\n")}\r\n`;
}

/** A cell that reads as a number, with the Excel format that shows it the same way. */
export interface NumericCell {
  value: number;
  format: string | null;
}

/**
 * A cell's number, or null when it should stay text. Codes and ids are text:
 * a leading zero ("01234"), or more digits than Excel can hold exactly.
 */
export function parseNumericCell(text: string): NumericCell | null {
  const match = NUMERIC.exec(text.trim());
  if (!match) return null;
  const [, sign, dollar, whole, decimals = "", percent] = match;
  const digits = whole.replace(/,/g, "");
  if (digits.length > 1 && digits.startsWith("0")) return null;
  if (digits.length + decimals.length > 15) return null;
  if (dollar && percent) return null;
  let value = Number(`${digits}${decimals ? `.${decimals}` : ""}`);
  if (sign === "-") value = -value;
  const grouped = whole.includes(",");
  const fraction = decimals ? `.${"0".repeat(decimals.length)}` : "";
  let format: string | null = null;
  if (percent) {
    value /= 100;
    format = `${grouped ? "#,##0" : "0"}${fraction}%`;
  } else if (dollar) {
    format = `"$"${grouped ? "#,##0" : "0"}${fraction}`;
  } else if (grouped) {
    format = `#,##0${fraction}`;
  } else if (decimals) {
    format = `0${fraction}`;
  }
  return { value, format };
}

// Control characters XML 1.0 does not allow.
// eslint-disable-next-line no-control-regex -- matching them is the point
const XML_INVALID = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g;

/** The text without characters XML cannot hold, lone surrogates included. */
function xmlSafe(value: string): string {
  let out = "";
  for (let i = 0; i < value.length; i++) {
    const code = value.charCodeAt(i);
    if (code >= 0xd800 && code <= 0xdbff) {
      const next = value.charCodeAt(i + 1);
      if (next >= 0xdc00 && next <= 0xdfff) out += value[i] + value[++i];
    } else if (code < 0xdc00 || code > 0xdfff) {
      out += value[i];
    }
  }
  return out.replace(XML_INVALID, "");
}

function xmlText(value: string): string {
  return xmlSafe(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** "A", "B", ... "Z", "AA" for a 0-based column. */
export function columnName(index: number): string {
  let name = "";
  for (let n = index + 1; n > 0; n = Math.floor((n - 1) / 26)) {
    name = String.fromCharCode(65 + ((n - 1) % 26)) + name;
  }
  return name;
}

// Excel's limit on the characters in one cell.
const MAX_CELL_LENGTH = 32767;

const MAIN_NS = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
const REL_NS = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const PKG_REL_NS = "http://schemas.openxmlformats.org/package/2006/relationships";
const XML_HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';

// Words that name an identifier, and words that only qualify one ("number" in
// "Section number"). A header made of these alone names identifiers.
const IDENTIFIER_NOUNS = new Set(["§", "§§", "mcl", "section", "sec", "citation", "statute", "rule", "docket", "bill", "act", "zip", "phone"]);
const IDENTIFIER_QUALIFIERS = new Set(["public", "number", "no", "#", "id", "ref", "reference", "code"]);

/**
 * A header that names identifiers: every word is one of the words above
 * ("Section", "MCL Sec.", "Section(s)", "Statute/Section", "§§", "Bill No.",
 * "Public Act No.", "Docket #"), with at least one noun, or it ends in "ID"
 * ("Employee ID"). Any other word makes it a quantity: "Citation issued",
 * "Bills passed", "Number of rules".
 */
export function isIdentifierHeader(header: string): boolean {
  if (/\bid\s*$/i.test(header)) return true;
  const words = header
    .toLowerCase()
    // "Section(s)" is "Section"; "Statute/Section" is two words.
    .replace(/\(s\)/g, "")
    .replace(/[.:,()/]/g, " ")
    .split(/\s+/)
    .filter(Boolean)
    // "Sections", "Bills", "Nos." name the same thing as the singular.
    .map((word) => (word.length > 2 ? word.replace(/s$/, "") : word));
  return (
    words.some((word) => IDENTIFIER_NOUNS.has(word)) &&
    words.every((word) => IDENTIFIER_NOUNS.has(word) || IDENTIFIER_QUALIFIERS.has(word))
  );
}
// Shaped like a section number: "18.1364", "18.1364a", "18.1364aa", "712A.1".
const SECTION_SHAPE = /^\d+[a-z]{0,2}\.\d+[a-z]{0,2}$/i;

/**
 * A column of section numbers, known by its values: most of them are shaped
 * like section numbers, and at least one has a letter ("18.1364a"). One
 * "2.5M" among plain numbers is not enough to turn the column into text.
 */
function holdsSectionNumbers(values: string[]): boolean {
  const filled = values.filter(Boolean);
  const sections = filled.filter((value) => SECTION_SHAPE.test(value));
  return sections.some((value) => /[a-z]/i.test(value)) && sections.length * 2 > filled.length;
}

/**
 * Columns whose numbers are identifiers, kept as text: MCL 324.10 is not
 * 324.1, and it comes after 324.9. Known by the header, or by a column that
 * holds mostly section numbers.
 */
export function identifierColumns(rows: TableRows): Set<number> {
  const columns = new Set<number>();
  const [header = [], ...body] = rows;
  header.forEach((name, c) => {
    if (isIdentifierHeader(name)) columns.add(c);
  });
  header.forEach((_, c) => {
    if (holdsSectionNumbers(body.map((row) => row[c] ?? ""))) columns.add(c);
  });
  return columns;
}

/**
 * The parts of a one-sheet workbook: the first row is a bold header that
 * stays in view while scrolling, numbers are numbers in their shown format
 * (except in identifier columns), and everything else is text.
 */
export function xlsxParts(rows: TableRows): Record<string, string> {
  const textColumns = identifierColumns(rows);
  // Style 0 is the default, 1 the header, 2 wraps a cell's lines; numbers add
  // one per format.
  const formats: string[] = [];
  const styleFor = (format: string | null) => {
    if (!format) return 0;
    let index = formats.indexOf(format);
    if (index === -1) index = formats.push(format) - 1;
    return 3 + index;
  };

  const widths: number[] = [];
  const sheetRows = rows.map((row, r) => {
    const cells = row.map((raw, c) => {
      const text = raw.slice(0, MAX_CELL_LENGTH);
      widths[c] = Math.max(widths[c] ?? 0, ...text.split("\n").map((line) => line.length));
      const ref = `${columnName(c)}${r + 1}`;
      if (!text) return "";
      const numeric = r === 0 || textColumns.has(c) ? null : parseNumericCell(text);
      if (numeric) {
        const style = styleFor(numeric.format);
        return `<c r="${ref}"${style ? ` s="${style}"` : ""}><v>${numeric.value}</v></c>`;
      }
      const style = r === 0 ? ' s="1"' : text.includes("\n") ? ' s="2"' : "";
      return `<c r="${ref}" t="inlineStr"${style}><is><t xml:space="preserve">${xmlText(text)}</t></is></c>`;
    });
    return `<row r="${r + 1}">${cells.join("")}</row>`;
  });

  const cols = widths.length
    ? `<cols>${widths
        .map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${Math.min(60, Math.max(10, w + 2))}" customWidth="1"/>`)
        .join("")}</cols>`
    : "";
  const frozenHeader =
    rows.length > 1
      ? '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>'
      : "";

  const numFmts = formats.length
    ? `<numFmts count="${formats.length}">${formats
        .map((code, i) => `<numFmt numFmtId="${164 + i}" formatCode="${xmlText(code)}"/>`)
        .join("")}</numFmts>`
    : "";
  const xfs = [
    '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>',
    '<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/>',
    '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>',
    ...formats.map(
      (_, i) => `<xf numFmtId="${164 + i}" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>`
    ),
  ];

  return {
    "[Content_Types].xml":
      `${XML_HEAD}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
      '<Default Extension="xml" ContentType="application/xml"/>' +
      '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
      '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>' +
      '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
      "</Types>",
    "_rels/.rels":
      `${XML_HEAD}<Relationships xmlns="${PKG_REL_NS}">` +
      `<Relationship Id="rId1" Type="${REL_NS}/officeDocument" Target="xl/workbook.xml"/>` +
      "</Relationships>",
    "xl/workbook.xml":
      `${XML_HEAD}<workbook xmlns="${MAIN_NS}" xmlns:r="${REL_NS}">` +
      '<sheets><sheet name="Table" sheetId="1" r:id="rId1"/></sheets></workbook>',
    "xl/_rels/workbook.xml.rels":
      `${XML_HEAD}<Relationships xmlns="${PKG_REL_NS}">` +
      `<Relationship Id="rId1" Type="${REL_NS}/worksheet" Target="worksheets/sheet1.xml"/>` +
      `<Relationship Id="rId2" Type="${REL_NS}/styles" Target="styles.xml"/>` +
      "</Relationships>",
    "xl/worksheets/sheet1.xml":
      `${XML_HEAD}<worksheet xmlns="${MAIN_NS}">${frozenHeader}${cols}<sheetData>${sheetRows.join("")}</sheetData></worksheet>`,
    "xl/styles.xml":
      `${XML_HEAD}<styleSheet xmlns="${MAIN_NS}">${numFmts}` +
      '<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts>' +
      '<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>' +
      '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>' +
      '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
      `<cellXfs count="${xfs.length}">${xfs.join("")}</cellXfs>` +
      '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>' +
      "</styleSheet>",
  };
}

/** The workbook as a zip, loading the zip library only when a user asks for one. */
export async function toXlsx(rows: TableRows): Promise<Blob> {
  const { default: JSZip } = await import("jszip");
  const zip = new JSZip();
  for (const [path, xml] of Object.entries(xlsxParts(rows))) zip.file(path, xml);
  return zip.generateAsync({ type: "blob", mimeType: XLSX_MIME, compression: "DEFLATE" });
}

/** "mackinac-table-2026-11-18.csv", in the user's local date. */
export function tableFileName(format: TableFileFormat, now = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  const day = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  return `mackinac-table-${day}.${format}`;
}

/** Save the rows as a file in the chosen format. */
export async function downloadTable(rows: TableRows, format: TableFileFormat): Promise<void> {
  const blob =
    format === "csv"
      ? new Blob([toCsv(rows)], { type: "text/csv;charset=utf-8" })
      : await toXlsx(rows);
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = tableFileName(format);
  document.body.appendChild(link);
  link.click();
  link.remove();
  // Some browsers start the download after the click returns.
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
