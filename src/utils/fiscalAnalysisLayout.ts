/**
 * Page layout left behind in flat fiscal analysis text: the running header
 * printed on every page, page-bottom footnotes, and `Sec. N – Title` item
 * headings. PyMuPDF stores all of it as one run-on string, so each is found
 * by its text shape alone.
 */

// "House Fiscal Agency HBs 6247, 6248, and 6249 as introduced Page 2 of 4": the
// running header lands in the middle of a sentence on every page. What follows
// the bills varies too much to list ("as reported from House committee", "as
// referred from Health Policy", "(proposed H-3 substitute)", "CR-1", or
// nothing), so the header is read up to the page stamp that ends it. Real
// headers run under 80 characters and hold no sentence punctuation besides
// "et al." and "etc.".
const BILL_KIND = String.raw`(?:SBs?|HBs?|S\.B\.s?|H\.B\.s?|[HS]JRs?|(?:House|Senate)\s+Bills?)`;
const BILL_START = String.raw`${BILL_KIND}\s+(?:\d|[A-Z]{1,2}\b)`;
const HEADER_UP_TO_PAGE = String.raw`${BILL_START}(?:[^.;!?]|\bet\s+al\.|\betc\.){0,100}?(?=\s+Page\s+\d+\s+of\s+\d+\b)`;

// Older House analyses end the header with a date instead: "HB 4513-4514 10/12/11".
const HEADER_WITH_DATE = String.raw`${BILL_START}[^.;!?]{0,40}?\s+\d{1,2}\/\d{1,2}\/\d{2,4}\b`;

// No page stamp after it: the header is only trusted with a bill list and a
// stage ("SBs 512 (S-4) and 513 (S-4) as passed", "HB 4148 and HJR E as
// enacted", "SB 209 and related bills as reported from House committee").
const BILL_REF = String.raw`(?:\d+|[A-Z]{1,2})(?:\s+\((?:proposed\s+)?[HS]-\d+(?:\s+substitutes?)?\))?`;
const BILL_JOIN = String.raw`(?:\s*,\s*(?:and\s+)?|\s+(?:and|&|to|through)\s+|\s*[-–]\s*)`;
const BILL_LIST = String.raw`${BILL_KIND}\s+${BILL_REF}(?:${BILL_JOIN}(?:${BILL_KIND}\s+)?${BILL_REF})*(?:\s+and\s+related\s+bills)?`;
const STAGE = String.raw`as\s+(?:re-)?(?:passed|enacted|reported|introduced|enrolled|adopted|referred|discharged)\b(?:\s+(?:by|from)\s+(?:the\s+)?(?:(?:House|Senate)\s+)?(?:committee|House|Senate)\b)?`;
const HEADER_WITH_STAGE = String.raw`${BILL_LIST}\s+${STAGE}`;

export const RUNNING_HEADER_RE = new RegExp(
  String.raw`\b(?:House|Senate)\s+Fiscal\s+Agency\s+(?:${HEADER_UP_TO_PAGE}|${HEADER_WITH_DATE}|${HEADER_WITH_STAGE})`,
  "gi"
);

// Senate Fiscal Agency page footer: the bill numbers, then the session years
// ("sb357/358/2526", "sb973-978/2526", "sb512&513/0304", "sb29-34/36-39/2526",
// "sb180etal./0102", "sb747etc./9798", "hb4102(s-1)/1516"). Every bill of the
// package is joined on with "/", "&", "-" or ",", and a later bill can repeat
// its chamber ("sb21&hb4524/9798", "sb966/hb5806/5807/2526"), so the whole run
// has to go or its tail ("/2526", or "sb21&" in front of the title) is left in
// the sentence. A run of several bills is only trusted when it ends in
// a session (Michigan's start in odd years: "2526" is 2025-26), which keeps
// dates such as "SB 1-10/12/2025" as text. A single bill keeps any year
// ("sb85/2021", "hb4398/2021"). Nothing is taken in front of a further
// "/digit", the rest of a date.
const SESSION_YEARS = (() => {
  const pairs: string[] = [];
  for (let year = 1995; year < 2050; year += 2) {
    const yy = (n: number) => String(n % 100).padStart(2, "0");
    pairs.push(`${yy(year)}${yy(year + 1)}`);
  }
  return `(?:${pairs.join("|")})`;
})();
const FOOTER_CHAMBER = String.raw`(?:sb|hb|sjr|hjr)`;
const FOOTER_BILL = String.raw`\d+[a-z]?(?:\s*\([sh]-\d+\))?`;
const FOOTER_BILLS = String.raw`${FOOTER_BILL}(?:\s*[/&,-]\s*(?:${FOOTER_CHAMBER}\s*)?${FOOTER_BILL})*`;
const FOOTER_ET_AL = String.raw`(?:\s*(?:et\s*al|etc)\.?)?`;
const NOT_A_DATE = String.raw`\b(?!\s*\/\s*\d)`;
export const BILL_FOOTER_RE = new RegExp(
  String.raw`\b${FOOTER_CHAMBER}\s*(?:${FOOTER_BILLS}${FOOTER_ET_AL}\s*\/\s*${SESSION_YEARS}|\d+\s*\/\s*\d{2,4})${NOT_A_DATE}`,
  "gi"
);

// The same footer with its "sb"/"hb" lost in extraction ("Page 2 of 8 878/2526
// Sec. 310", "…senate.michigan.gov/sfa 4047/2526 FISCAL IMPACT", "…/sfa 5819
// 5824 /1112", "…/sfa 559,561&912/2526"). Without the letters it is only
// trusted straight after the page stamp or the SFA address it prints beside,
// and with a session: the next page can open on a date ("Page 2 of 4 10/1/2025
// the department").
export const BARE_BILL_FOOTER_RE = new RegExp(
  String.raw`(?<=\bPage\s+\d+\s+of\s+\d+(?:\s+Pages?)?\s+|\bsenate\.michigan\.gov\/sfa\/?\s+)${FOOTER_BILL}(?:(?:\s*[/&,-]\s*|\s+)${FOOTER_BILL})*\s*\/\s*${SESSION_YEARS}${NOT_A_DATE}`,
  "gi"
);

export const PAGE_STAMP_RE = /\bPage\s+\d+\s+of\s+\d+(?:\s+Pages?)?\b/gi;

// In this order: the bare footer is read from the page stamp in front of it.
export const PAGE_FOOTER_PATTERNS: RegExp[] = [BARE_BILL_FOOTER_RE, PAGE_STAMP_RE, BILL_FOOTER_RE];

// A footnote sits at the bottom of its page, so in the flat text it runs up to
// the next page's running header (or the end of the document):
//   "…has been 1 https://example.gov/a House Fiscal Agency HBs 5 as introduced"
//   "…to prevent 4 A mineral interest is… House Fiscal Agency HBs 5 as introduced"
// A page can hold several ("1 … 2 … header"); their numbers run in order.
// The last page has no header after it, so only a link footnote is taken
// there: a text one could not be told apart from the closing sections.
const NOTE_START_RE = /\s(\d{1,2})\s+(?=[A-Z“"]|https?:\/\/)/g;
const NOTE_MAX_CHARS = 450;
const NOTE_MIN_CHARS = 15;

type NoteCandidate = { num: number; start: number; textStart: number };

function candidatesBefore(text: string, anchor: number, floor: number): NoteCandidate[] {
  const from = Math.max(floor, anchor - NOTE_MAX_CHARS * 3);
  const window = text.slice(from, anchor);
  return [...window.matchAll(NOTE_START_RE)].map((match) => ({
    num: Number(match[1]),
    start: from + (match.index ?? 0),
    textStart: from + (match.index ?? 0) + match[0].length,
  }));
}

/**
 * A link footnote ("3 https://…") is recognisable on its own. A text one
 * ("4 A mineral interest is…") could be body text such as "Tier 1 Schools
 * would…", so it also needs its reference mark in the body: the number glued
 * to a word ("minerals.1", "interest4").
 */
function isFootnote(text: string, num: number, note: string, linksOnly: boolean): boolean {
  if (num < 1 || note.length < NOTE_MIN_CHARS || note.length > NOTE_MAX_CHARS) return false;
  if (/^https?:\/\/\S+$/.test(note)) return true;
  if (linksOnly || !/[.!?]["”)]*$/.test(note)) return false;
  // "POSITIONS:", "Fiscal Analyst:": a section of the analysis, not a note.
  if (/\b[A-Z]{4,}:|\bAnalysts?:/.test(note)) return false;
  return new RegExp(String.raw`[A-Za-z][.,;:)”"’]?${num}(?=[\s,.;:)]|$)`).test(text);
}

/** Footnotes ending at `anchor`, last one first; empty when the page has none. */
function notesEndingAt(
  text: string,
  anchor: number,
  floor: number
): Array<{ num: number; start: number; note: string }> {
  const candidates = candidatesBefore(text, anchor, floor);
  const linksOnly = anchor === text.length;
  const notes: Array<{ num: number; start: number; note: string }> = [];
  let end = anchor;
  let want: number | null = null;
  for (let i = candidates.length - 1; i >= 0; i -= 1) {
    const candidate = candidates[i];
    if (candidate.textStart >= end) continue;
    if (want !== null && candidate.num !== want) continue;
    const note = text.slice(candidate.textStart, end).trim();
    if (!isFootnote(text, candidate.num, note, linksOnly)) {
      // The last note on the page must start at the closest number; earlier
      // ones may skip over numbers that are part of a note's own text.
      if (want === null) break;
      continue;
    }
    notes.push({ num: candidate.num, start: candidate.start, note });
    end = candidate.start;
    want = candidate.num - 1;
    if (want < 1) break;
  }
  return notes;
}

/**
 * Pulls page-bottom footnotes out of `text` and returns them as Markdown
 * paragraphs ("4\\. A mineral interest is…"), in number order.
 */
export function extractFootnotes(text: string): { text: string; notes: string[] } {
  const anchors = [...text.matchAll(new RegExp(RUNNING_HEADER_RE.source, "gi"))].map(
    (match) => match.index ?? 0
  );
  anchors.push(text.length);

  const cuts: Array<{ start: number; end: number }> = [];
  const found: Array<{ num: number; note: string }> = [];
  const seen = new Set<string>();
  let previousAnchor = 0;
  for (const anchor of anchors) {
    const notes = notesEndingAt(text, anchor, previousAnchor);
    if (notes.length) {
      cuts.push({ start: notes[notes.length - 1].start, end: anchor });
      for (const { num, note } of notes) {
        const key = `${num} ${note}`;
        if (seen.has(key)) continue;
        seen.add(key);
        found.push({ num, note });
      }
    }
    previousAnchor = anchor;
  }

  let out = text;
  for (const cut of cuts.reverse()) {
    out = `${out.slice(0, cut.start)} ${out.slice(cut.end)}`;
  }
  found.sort((a, b) => a.num - b.num);
  return {
    text: out.replace(/\s+/g, " ").trim(),
    notes: found.map(({ num, note }) =>
      /^https?:\/\//.test(note) ? `${num}\\. [${note}](${note})` : `${num}\\. ${note}`
    ),
  };
}

// "Sec. 35105 – Protected State Lands Current law generally…": a boilerplate
// item title runs straight into the body. A title is Capitalized words (plus
// small joiners) and is only trusted when a sentence opening ("Current law",
// "The bill", "Part 651") follows it, which keeps budget lines such as
// "Sec. 11m – Increases by $5.0 million…" as text.
const SEC_TITLE_RE = /(?<![\w(•])Sec\.\s+(\d+[a-z]?)\s+[–—]\s+/g;
const TITLE_JOINERS = new Set(["of", "and", "the", "for", "to", "in", "on", "or", "by", "with", "from", "at"]);
const BODY_STARTERS = new Set([
  "The", "This", "These", "Current", "Currently", "Under", "Existing", "Prior", "Previously",
  "Beginning", "Each", "It", "In", "A", "An", "Any", "If", "When", "Effective", "Proposed",
  "Unless", "Upon", "Notwithstanding", "Except", "After", "Before", "Within", "Following",
  "Part", "Parts", "Section", "Sections",
]);
const MAX_TITLE_WORDS = 10;

function readSecTitle(text: string, from: number): { title: string; end: number } | null {
  const words = [...text.slice(from, from + 160).matchAll(/\S+/g)];
  const title: string[] = [];
  let end = from;
  for (let i = 0; i < words.length; i += 1) {
    const token = words[i][0];
    // "In Aid", "A Allocation": a starter followed by another Capitalized
    // word is part of the title; "In 2025", "The bill" open the body.
    const opensBody = BODY_STARTERS.has(token) && /^[a-z0-9(“"$]/.test(words[i + 1]?.[0] ?? "");
    if (opensBody) {
      while (TITLE_JOINERS.has(title[title.length - 1])) title.pop();
      return title.length ? { title: title.join(" "), end } : null;
    }
    if (/^[A-Z][A-Za-z'’&/-]*$/.test(token) || (TITLE_JOINERS.has(token) && title.length > 0)) {
      title.push(token);
    } else {
      return null;
    }
    if (title.length > MAX_TITLE_WORDS) return null;
    end = from + (words[i].index ?? 0) + token.length;
  }
  return null;
}

/** `Sec. N – Title` headings in `text`: where each starts, where its body begins. */
export function findSecHeadings(text: string): Array<{ start: number; end: number; heading: string }> {
  const headings: Array<{ start: number; end: number; heading: string }> = [];
  for (const match of text.matchAll(SEC_TITLE_RE)) {
    const start = match.index ?? 0;
    const found = readSecTitle(text, start + match[0].length);
    if (found) headings.push({ start, end: found.end, heading: `Sec. ${match[1]} – ${found.title}` });
  }
  return headings;
}
