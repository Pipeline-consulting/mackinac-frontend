const MAX_SENTENCES = 2;
const MAX_CHARS = 320;

/**
 * "[1]", "[1, 3]", "[2-3]", "[1–3]" (PIP-1303). One or two digits: markers
 * number a suggestion's few citations, so "[2019]" is left as written.
 */
const CITATION_MARKER = /\s*\[\d{1,2}(?:\s*[,–-]\s*\d{1,2})*\]/g;

/** The line the backend appends to a rationale written without the bill text. */
const NO_FULL_TEXT_NOTE = /\s*Note: generated without full bill text \(title and description only\)\.?/g;

/**
 * A sentence ends at . ! or ? followed by a capitalised word, so "$2.5" and
 * "MCL 205.901" stay whole. Not after an abbreviation ("U.S.", "Rec. No. 4").
 */
const SENTENCE_BREAK =
  /(?<![A-Z]\.[A-Z]\.|\b(?:Rec|No|Nos|Mr|Mrs|Ms|Dr|Pub|Sec|Secs|St|Inc|Co|vs|Gov|Sen|Rep|Mich|etc|e\.g|i\.e)\.)(?<=[.!?]["')\]]*)\s+(?=["(]?[A-Z])/;

/** The bill page's text for a "No position" suggestion with no basis (AiSuggestionCard). */
export const NO_POSITION_DEFAULT_BASIS =
  "No published recommendation reasonably applies to this bill. A position may already exist in email or memory — it just is not recorded here.";

/**
 * An AI position suggestion's basis, short enough for an email: no citation
 * markers, two sentences when they fit in 320 characters, else the first
 * sentence, cut at a word only when that alone is too long. Null when nothing
 * is left.
 */
export function shortSuggestionText(text: string | null | undefined): string | null {
  const cleaned = String(text ?? "")
    .replace(NO_FULL_TEXT_NOTE, "")
    .replace(CITATION_MARKER, "")
    .replace(/\s+/g, " ")
    .trim();
  if (!cleaned) return null;
  const sentences = cleaned.split(new RegExp(SENTENCE_BREAK, "g"));
  let short = sentences.slice(0, MAX_SENTENCES).join(" ").trim();
  if (short.length > MAX_CHARS) short = sentences[0].trim();
  if (short.length > MAX_CHARS) {
    const cut = short.slice(0, MAX_CHARS);
    const space = cut.lastIndexOf(" ");
    short = `${(space > 0 ? cut.slice(0, space) : cut).replace(/[\s,;:]+$/, "")}…`;
  }
  return short;
}
