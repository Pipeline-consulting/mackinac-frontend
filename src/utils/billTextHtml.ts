/**
 * Whether a stored bill document actually holds bill text. Some rows are blank
 * or are a firewall block page the scraper saved instead of the bill
 * (PIP-1307); both should read as "no text yet", not as a frame to scroll.
 */

const MIN_READABLE_CHARS = 20;

/**
 * Both answers come from the start of the page, so only that much is scanned:
 * stored pages can be several MB, and an unclosed <script> makes the tag
 * regex rescan to the end once per opening tag.
 */
const SCAN_CHARS = 100_000;

/** The page the legislature's firewall serves to blocked scrapers. */
const FIREWALL_PAGE = /attack blocked by web application protection|check point.{0,40}cloudguard/i;

/** Visible text of an HTML document: no tags, scripts, styles or comments. */
export function visibleHtmlText(html: string): string {
  return html
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<(script|style|noscript|head)\b[\s\S]*?<\/\1\s*>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;|&#160;|&#xa0;/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function hasReadableBillText(html: string | null | undefined): boolean {
  if (!html) return false;
  const text = visibleHtmlText(html.slice(0, SCAN_CHARS));
  if (text.length < MIN_READABLE_CHARS) return false;
  return !FIREWALL_PAGE.test(text.slice(0, 600));
}

/**
 * Bill text as the legislature lays it out, for surfaces that cannot show the
 * page itself (the chat side viewer needs text it can search). Each `<p>` is a
 * paragraph; the line breaks inside it are only source wrapping.
 */
export type BillTextMark = "strike" | "new";
export type BillTextRun = { text: string; mark?: BillTextMark };
/**
 * Where the legislature's page places a paragraph, as the Full text tab shows
 * it: first line indented, centered and bold ("THE PEOPLE OF THE STATE OF
 * MICHIGAN ENACT:"), centered, or, when unset, a flush-left line that
 * continues the paragraph above.
 */
export type BillTextLayout = "indent" | "heading" | "centered";
export type BillTextBlock =
  | { kind: "paragraph"; runs: BillTextRun[]; layout?: BillTextLayout }
  | { kind: "table"; rows: BillTextRun[][][] };

// Each pattern is matched against one class name of the element.
// Margin line numbers ("1", "2", …) sit in their own paragraphs.
const SKIP_CLASS = /^LineNumbering$/i;
// The rest of a paragraph that a page break cut ("Statutepartialparagraph").
const CONTINUED_CLASS = /partialparagraph$/i;
// Layout of the legislature's Word template classes, as the page stylesheet sets
// them: the current template (2025 on) and the `mibill*` one before it (2017-2024).
// The stylesheet itself never reaches the viewer: `GET /documents/{uuid}` sends
// only the page body.
// Centered and bold: "HOUSE BILL NO. 4001", "THE PEOPLE OF THE STATE OF MICHIGAN ENACT:".
const HEADING_CLASS =
  /^(?:Enactment|ChamberSubstituteFor|LongBillNumber(?:Sub)?|AltMeasureLongBillNo|EnrollBillNum|mibill(?:enactment|longbillnumber|billnumber))$/i;
// Centered: "STATE OF MICHIGAN", "Act No. 9", page headers.
const CENTERED_CLASS =
  /^(?:ActTitle|EnrollCenter(?:Date)?|EnrollEnact|EnrollHeading|EnrollSOM|PageHeader|mibill(?:header|actno|acttitle|approvegovernor(?:date)?|articletitle|chapter|effectivedateheading|enact|filesecretaryofstate(?:date)?|legislature|nonstatutecenter|part|publicactno|ruleschaptertitle|session|state|statutecenter))$/i;
// Flush-left lines that continue the paragraph above: the title's second and
// third lines, signature lines. Any other paragraph starts its own, indented,
// so a class missing here never merges paragraphs.
const FLUSH_CLASS =
  /^(?:(?:mi)?BillTitleLine\d+|Enroll(?:Sig\w*|Approved)|mibill(?:clerkofrepsig|secofsenatesig|secofstatesig|governorsig)\w*|mibillapproveddate)$/i;
// Uppercase only through the stylesheet ("the peoplE of the state of michigan enact:").
const UPPERCASE_CLASS =
  /^(?:Enactment|ChamberSubstituteFor|LongBillNumber(?:Sub)?|AltMeasureLongBillNo|ActTitle|EnrollHeading|EnrollSOM|mibill(?:enactment|longbillnumber|header|acttitle|articletitle|chapter|legislature|part|ruleschaptertitle|session|state))$/i;
// Headings the browser draws bold without any style ("HOUSE BILL No. 4045" in an h1).
const BOLD_TAGS = new Set(["H1", "H2", "H3", "H4", "H5", "H6"]);
const STRIKE_CLASS = /^(?:FormattedStrike|mibillstrike)$/i;
const NEW_CLASS = /^(?:FormattedNew|mibillnew)$/i;
const STRIKE_TAGS = new Set(["S", "STRIKE", "DEL"]);
const PARAGRAPH_TAGS = new Set(["P", "H1", "H2", "H3", "H4", "H5", "H6", "LI"]);
const SKIPPED_TAGS = new Set(["SCRIPT", "STYLE", "NOSCRIPT", "HEAD", "TEMPLATE"]);

function hasClass(el: Element, pattern: RegExp): boolean {
  return (el.getAttribute("class") || "").split(/\s+/).some((name) => pattern.test(name));
}

const CSS_PROPERTIES = {
  "text-align": /(?:^|;)\s*text-align\s*:([^;]*)/gi,
  "text-indent": /(?:^|;)\s*text-indent\s*:([^;]*)/gi,
  "font-weight": /(?:^|;)\s*font-weight\s*:([^;]*)/gi,
  "text-transform": /(?:^|;)\s*text-transform\s*:([^;]*)/gi,
};

/** The last value of a property in an inline style; later ones win, as in the browser. */
function cssValue(declarations: string, property: keyof typeof CSS_PROPERTIES): string {
  let value = "";
  for (const match of declarations.matchAll(CSS_PROPERTIES[property])) value = match[1].trim().toLowerCase();
  return value;
}

const BOLD_SELECTOR = 'b, strong, [style*="font-weight:bold" i]';

/** Bold set on the words, not the paragraph: `<p align=center><b>HOUSE BILL NO. 4001</b></p>`. */
function allTextBold(el: Element): boolean {
  const walker = el.ownerDocument.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  let any = false;
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (!node.textContent?.trim()) continue;
    if (!node.parentElement?.closest(BOLD_SELECTOR)) return false;
    any = true;
  }
  return any;
}

/**
 * Inline style over the class, over the `align` attribute: the browser's order
 * (`align` is a presentational hint any class rule overrides).
 */
function paragraphStyle(el: Element): { layout?: BillTextLayout; uppercase: boolean } {
  const style = el.getAttribute("style") || "";
  const uppercase = hasClass(el, UPPERCASE_CLASS) || cssValue(style, "text-transform") === "uppercase";
  const heading = hasClass(el, HEADING_CLASS);
  const align =
    cssValue(style, "text-align") ||
    (heading || hasClass(el, CENTERED_CLASS) ? "center" : (el.getAttribute("align") || "").toLowerCase());
  if (align === "center") {
    const bold =
      heading ||
      BOLD_TAGS.has(el.tagName) ||
      /^(?:bold|[6-9]00)$/.test(cssValue(style, "font-weight")) ||
      allTextBold(el);
    return { layout: bold ? "heading" : "centered", uppercase };
  }
  const indent = cssValue(style, "text-indent");
  const flush = indent ? !(parseFloat(indent) > 0) : hasClass(el, FLUSH_CLASS);
  return { layout: flush ? undefined : "indent", uppercase };
}

function runsOf(root: Element, uppercase = false): BillTextRun[] {
  const runs: BillTextRun[] = [];
  const push = (text: string, mark?: BillTextMark) => {
    const value = uppercase ? text.toUpperCase() : text;
    const last = runs[runs.length - 1];
    if (last && last.mark === mark) last.text += value;
    else runs.push({ text: value, mark });
  };
  const walk = (node: Node, mark?: BillTextMark) => {
    if (node.nodeType === 3) {
      push((node.textContent || "").replace(/\s+/g, " "), mark);
      return;
    }
    if (node.nodeType !== 1) return;
    const el = node as Element;
    if (SKIPPED_TAGS.has(el.tagName)) return;
    if (el.tagName === "BR") {
      push(" ", mark);
      return;
    }
    const own: BillTextMark | undefined =
      STRIKE_TAGS.has(el.tagName) || hasClass(el, STRIKE_CLASS) ? "strike" : hasClass(el, NEW_CLASS) ? "new" : undefined;
    el.childNodes.forEach((child) => walk(child, mark ?? own));
  };
  root.childNodes.forEach((child) => walk(child));
  return trimRuns(runs);
}

/**
 * One space between words across run edges ("public " + " " + "health"), as
 * the browser shows it, so a phrase search finds the text; no space at the ends.
 */
function trimRuns(runs: BillTextRun[]): BillTextRun[] {
  let spaceBefore = true;
  const out = runs
    .map((run) => {
      let text = run.text.replace(/\s+/g, " ");
      if (spaceBefore) text = text.replace(/^ /, "");
      if (text) spaceBefore = text.endsWith(" ");
      return { ...run, text };
    })
    .filter((run) => run.text);
  if (out.length) {
    out[0] = { ...out[0], text: out[0].text.replace(/^\s+/, "") };
    const end = out.length - 1;
    out[end] = { ...out[end], text: out[end].text.replace(/\s+$/, "") };
  }
  return out.filter((run) => run.text);
}

function tableRows(table: Element): BillTextRun[][][] {
  // Rows of this table only, not of a table nested in one of its cells.
  const rows = Array.from(table.querySelectorAll("tr"))
    .filter((row) => row.closest("table") === table)
    .map((row) =>
      Array.from(row.children)
        .filter((cell) => cell.tagName === "TD" || cell.tagName === "TH")
        // A merged cell keeps the columns it spans, so later cells stay under their headers.
        .flatMap((cell) => {
          const span = Math.max(1, Math.min(50, Number(cell.getAttribute("colspan")) || 1));
          return [trimRuns(blockRuns(cell)), ...Array.from({ length: span - 1 }, () => [])];
        })
    );
  // Word lays tables out with empty spacer columns; drop the ones that stay empty.
  const width = Math.max(0, ...rows.map((row) => row.length));
  const keep = Array.from({ length: width }, (_, i) => rows.some((row) => row[i]?.length));
  return rows
    .map((row) => row.filter((_, i) => keep[i]))
    .filter((row) => row.some((cell) => cell.length));
}

/** A table cell can hold several `<p>`; they read as one line, joined by spaces. */
function blockRuns(root: Element): BillTextRun[] {
  const paragraphs = root.querySelectorAll("p, li");
  if (!paragraphs.length) return runsOf(root);
  return Array.from(paragraphs).flatMap((p, i) => (i ? [{ text: " " }, ...runsOf(p)] : runsOf(p)));
}

/**
 * Paragraphs and tables of a stored bill page, in reading order. Returns null
 * where the browser's HTML parser is not available.
 */
export function billHtmlBlocks(html: string | null | undefined): BillTextBlock[] | null {
  if (!html) return [];
  if (typeof DOMParser === "undefined") return null;
  const doc = new DOMParser().parseFromString(html, "text/html");
  const blocks: BillTextBlock[] = [];

  const addParagraph = (runs: BillTextRun[], layout?: BillTextLayout, joinPrevious = false) => {
    const last = blocks[blocks.length - 1];
    if (joinPrevious && last?.kind === "paragraph") {
      last.runs = trimRuns([...last.runs, { text: " " }, ...runs]);
    } else {
      blocks.push({ kind: "paragraph", runs, layout });
    }
  };

  const visit = (el: Element) => {
    if (SKIPPED_TAGS.has(el.tagName)) return;
    if (el.tagName === "TABLE") {
      const rows = tableRows(el);
      if (rows.length) blocks.push({ kind: "table", rows });
      return;
    }
    if (PARAGRAPH_TAGS.has(el.tagName)) {
      if (hasClass(el, SKIP_CLASS)) return;
      const { layout, uppercase } = paragraphStyle(el);
      const runs = runsOf(el, uppercase);
      if (!runs.length) return;
      addParagraph(runs, layout, hasClass(el, CONTINUED_CLASS));
      return;
    }
    el.childNodes.forEach((child) => {
      if (child.nodeType === 1) {
        visit(child as Element);
      } else if (child.nodeType === 3 && (child.textContent || "").trim()) {
        // Loose text outside any paragraph still reads as its own paragraph.
        addParagraph([{ text: (child.textContent || "").replace(/\s+/g, " ").trim() }], "indent");
      }
    });
  };

  visit(doc.body);
  return blocks;
}
