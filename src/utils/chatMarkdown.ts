/**
 * Chat markdown helpers: readable storage-link labels and defense-in-depth
 * cleanup when models emit bare signed URLs or broken HTML anchors.
 */

/** The part of an address that marks it as a storage (or other signed) file link. */
const STORAGE_PATH = String.raw`(?:supabase\.co\/storage|\/object\/(?:sign|public)\/)`;
const STORAGE_HOST_HINT = new RegExp(STORAGE_PATH, "i");
const SIGNED_QUERY_HINT = /[?&](?:token|signature)=/i;

/**
 * Matches http(s) URLs that look like Supabase (or similar) storage/signed links.
 * A backtick ends one: in `` `https://…` `` it closes the code span, not the URL.
 */
const BARE_STORAGE_URL = new RegExp(
  String.raw`https?:\/\/[^\s<>[\]()"'\x60]+${STORAGE_PATH}[^\s<>[\]()"'\x60]*`,
  "gi"
);

/**
 * What an anchor's markup may run over. A stray `<a` in model output (opened
 * and never closed, or cut off) must not reach across a paragraph break (a
 * blank line) or into the next anchor: the text in between is the answer, and
 * a match that spans it replaces it with a single link.
 */
const BLANK_LINE = String.raw`\n[ \t\r]*\n`;
const ANCHOR_STOP = String.raw`<a\b|${BLANK_LINE}`;
/** Any character of an anchor's opening tag (up to its `>`) that is not past an ANCHOR_STOP. */
const IN_OPEN_TAG = String.raw`(?:(?!${ANCHOR_STOP})[^>])`;
/** Any character that is not past an ANCHOR_STOP. */
const IN_ANCHOR = String.raw`(?:(?!${ANCHOR_STOP})[\s\S])`;

/**
 * One attribute of an anchor's opening tag, the shape every leftover-tag pass
 * shares: a name, `=`, and a value in quotes or without spaces. A link address
 * (href, src) in quotes holds `urlChar`s. Any other quoted value (a title) may
 * be long and, in a tag known to close (`multiline`), wrap over lines, though
 * never across a blank line. Without a value, only the words that stand alone
 * in a real anchor (`download`, `hidden`, a `rel` word left unquoted, a
 * `data-`/`aria-` flag): any other bare word is the text of the answer. So a
 * stray `<a` cannot take the words after it for attributes and delete them up
 * to some later `>` ("the ratio a > b").
 */
const ATTR_NAME = String.raw`[A-Za-z_:][\w:-]{0,60}`;
const UNQUOTED_VALUE = String.raw`[^\s"'<>=\x60]{1,2000}(?=[\s/>]|$)`;
function anchorAttribute(urlChar: string, multiline: boolean): string {
  const quoted = (q: string) =>
    multiline ? String.raw`${q}(?:(?!${BLANK_LINE})[^${q}<>]){0,2000}${q}` : String.raw`${q}[^${q}<>\n]{0,2000}${q}`;
  const url = String.raw`(?:href|src)\s*=\s*(?:"${urlChar}{0,2000}"|'${urlChar}{0,2000}'|${UNQUOTED_VALUE})`;
  const other = String.raw`(?!(?:href|src)\s*=)${ATTR_NAME}\s*=\s*(?:${quoted('"')}|${quoted("'")}|${UNQUOTED_VALUE})`;
  const alone = String.raw`(?:download|hidden|noopener|noreferrer|nofollow|(?:data|aria)-[\w-]{1,60})(?=[\s/>])`;
  return `(?:${url}|${other}|${alone})`;
}

/**
 * Well-formed HTML anchors. Quantifiers are bounded: unquoted or unclosed
 * anchors in model output otherwise backtrack for tens of seconds and hang
 * the render (a 99KB run of `<a href="...">label ` took ~59s unbounded).
 * Neither the opening tag, its address included, nor the label crosses a
 * blank line (Markdown link text cannot span paragraphs), and the label stops
 * at another `<a`: anchors do not nest.
 */
const HTML_ANCHOR = new RegExp(
  String.raw`<a\b(${IN_OPEN_TAG}{0,500})\bhref\s*=\s*(["'])((?:(?!${BLANK_LINE})[^"'<>]){0,2000})\2(${IN_OPEN_TAG}{0,500})>(${IN_ANCHOR}{0,4000}?)<\/a>`,
  "gi"
);

/**
 * A complete opening tag (`<a ...>`) or closing tag left over once the anchors
 * have been read. Its address may hold a space (a file name written out), but
 * the tag must have the shape of attributes up to its `>`.
 */
const LEFTOVER_ATTRIBUTE = anchorAttribute(`[^"'<>\\n]`, true);
const LEFTOVER_ANCHOR_TAG = new RegExp(
  String.raw`<a(?:\s+${LEFTOVER_ATTRIBUTE}(?:\s*${LEFTOVER_ATTRIBUTE}){0,19})?\s*\/?>|<\/a\s*>`,
  "gi"
);

/**
 * An opening tag that never ends (`<a href="https://example.com/x and the
 * sentence goes on`): only its `<a` and whole attributes, and an address cut
 * off at its first space, so the words after it stay.
 */
// The two attribute shapes differ in what a quoted value may hold: a complete
// tag (LEFTOVER) is closed by its `>`, so its address may hold a space and a
// title may wrap; an unfinished one is not, so its address ends at the first
// space, its other values stay on their line, and the words after it stay text.
const UNFINISHED_ATTRIBUTE = anchorAttribute(`[^"'<>\\s]`, false);
const CUT_OFF_ADDRESS = String.raw`(?:href|src)\s*=\s*["']?[^\s"'<>]{0,2000}`;
/**
 * The storage or signed address an unfinished tag points at (any host the
 * bare-URL pass knows), kept as text for that pass to link.
 */
const STORAGE_URL_IN_TAG = new RegExp(String.raw`https?:\/\/[^\s"'<>]*${STORAGE_PATH}[^\s"'<>]*`, "i");
const UNFINISHED_ANCHOR_OPEN = new RegExp(
  String.raw`<a(?:\s+${UNFINISHED_ATTRIBUTE}(?:\s*${UNFINISHED_ATTRIBUTE}){0,19}(?:\s+${CUT_OFF_ADDRESS})?|\s+${CUT_OFF_ADDRESS})`,
  "gi"
);
/**
 * A `<a` that is still there after the passes above (`<a and then the ratio a
 * > b`, `0<a<1`): no tag shape at all. Left in, rehype-raw would open a link
 * there that never closes and runs over the rest of the answer. Its `<` is
 * escaped instead, so it shows as written and the text keeps its meaning.
 */
const STRAY_ANCHOR_START = /<(a\b)/gi;

/**
 * How a tag leads up to a storage address: `<a`, attributes of the shared
 * shape (on one line or several), then `href=` with the address as its value.
 * Text between a stray `<a` and an address does not have this shape, so it is
 * never taken for part of the tag and deleted with it.
 */
const STORAGE_HREF_LEAD = String.raw`<a(?:\s+${LEFTOVER_ATTRIBUTE}){0,19}\s+(?:href|src)\s*=\s*["']?`;
/**
 * What may come between a storage address and its tag's `>`: the address's
 * closing quote and more attributes of the shared shape, nothing else. Text
 * up to some later `>` ("and more, where x > y") is not the tag's.
 */
const STORAGE_TAG_REST = String.raw`["']?(?:\s*${LEFTOVER_ATTRIBUTE}){0,19}\s*`;

/** An opening tag whose address is a storage URL, mangled tail and all. */
const STORAGE_ANCHOR_TAG = new RegExp(
  String.raw`${STORAGE_HREF_LEAD}https?:\/\/[^\s"'<>]*supabase\.co\/storage[^\s"'<>]*${STORAGE_TAG_REST}\/?>`,
  "gi"
);

/**
 * Malformed / truncated HTML anchors that still contain a storage URL.
 * Models sometimes mangle long JWTs, leaving raw `<a href=...>` visible in the body.
 * The address is the tag's href (STORAGE_HREF_LEAD) or the start of its label
 * right after a tag of the shared shape (`<a href=foo>https://…</a>`), and
 * only STORAGE_TAG_REST may follow it before the `>`.
 */
const BROKEN_STORAGE_ANCHOR = new RegExp(
  String.raw`(?:${STORAGE_HREF_LEAD}|<a(?:\s+${LEFTOVER_ATTRIBUTE}){0,19}\s*\/?>\s{0,20})(https?:\/\/[^\s<>"']*supabase\.co\/storage\/[^\s<>"']*)${STORAGE_TAG_REST}(?:>\s*([^<\n]{1,200})(?:<\/a>)?|<\/a>)`,
  "gi"
);

/**
 * Web-search tool citation markers, e.g. `\ue200cite\ue202turn1view0\ue202turn0search13\ue201`.
 * The glyphs are often dropped or shown as spaces by the time they reach the UI.
 * Mirrors backend/agentic_chat/answer_normalizer.py.
 */
const CITE_TOKEN = "turn\\d+[a-z]+\\d+";
// Whitespace runs are bounded: an open-ended `[ \t]*` in front of a pattern is
// retried at every space of a long run, which is quadratic.
const CITE_MARKER = new RegExp(
  `([ \\t]{0,16})(\\ue200?)cite[\\ue202\\s]{0,16}${CITE_TOKEN}(?:[\\ue202\\s]{0,16}${CITE_TOKEN})*\\ue201?`,
  "g"
);
const BARE_CITE_TOKEN = /[ \t]{0,16}\bturn\d+(?:view|search|news)\d+\b/g;
const PRIVATE_USE_CHARS = /[\ue000-\uf8ff]/g;
/** A marker token touching any of these is a URL path or identifier, not a leak. */
const URLISH_CHARS = "/-._~?=&#%";

const JSON_ANSWER_START = /\{\s*\\?"answer\\?"\s*:\s*/g;
/**
 * Fenced or inline code: left exactly as the model wrote it. While a stream is
 * open an unclosed fence is code that is still arriving. In a finished message
 * it is a stray, and treating it as code would skip every cleanup pass for the
 * rest of the text, so only a fence that closes counts.
 */
const CODE_SPAN_STREAMING = /```[\s\S]*?(?:```|$)|`[^`\n]*`/g;
const CODE_SPAN_FINISHED = /```[\s\S]*?```|`[^`\n]*`/g;
/** Code the tracking step leaves alone: also ~~~ fences and double-backtick spans. */
const TRACKING_CODE_STREAMING = /```[\s\S]*?(?:```|$)|~~~[\s\S]*?(?:~~~|$)|``(?:[^`\n]|`(?!`))+``|`[^`\n]*`/g;
const TRACKING_CODE_FINISHED = /```[\s\S]*?```|~~~[\s\S]*?~~~|``(?:[^`\n]|`(?!`))+``|`[^`\n]*`/g;
const ANCHOR_TAG = /<a\b[^>]{0,2000}>/gi;
const LITERAL_NEWLINES = /(?:\\r)?\\n(?:(?:\\r)?\\n)*/g;
/**
 * A literal `\n` before one of these starts a Markdown block, so the text was
 * escaped even though the character before it is an ordinary letter.
 */
const MD_BLOCK_START = /^(?:[-*+#>|]|\d+[.)])/;
const SENTENCE_END = ".!?:;)]*>\"'";
const MAX_UNWRAP_PASSES = 5;

function mapOutsideCode(
  text: string,
  codeSpan: RegExp,
  fn: (segment: string) => string
): string {
  let out = "";
  let last = 0;
  for (const match of text.matchAll(codeSpan)) {
    const at = match.index ?? 0;
    out += fn(text.slice(last, at)) + match[0];
    last = at + match[0].length;
  }
  return out + fn(text.slice(last));
}

function codeSpans(text: string, codeSpan: RegExp): Array<[number, number]> {
  return [...text.matchAll(codeSpan)].map((m) => [
    m.index ?? 0,
    (m.index ?? 0) + m[0].length,
  ]);
}

function dropMarker(match: string, offset: number, full: string): string {
  const next = full.charAt(offset + match.length);
  return !next || /[\s.,;:)\]!?]/.test(next) ? "" : " ";
}

/**
 * While a stream is still open, hide a marker, anchor tag or `{"answer":` that
 * has only half arrived. Each pattern must look unmistakably like the real
 * thing: clipping a guess would delete the end of a finished answer.
 */
const PARTIAL_CITE_MARKER = new RegExp(
  `\\ue200(?:c(?:i(?:t(?:e(?:[\\ue202\\s]*turn\\d*[a-z]*\\d*)*)?)?)?)?$`
);
/** A trailing `<`, `<a`, `<a href="htt` or `</a` with no closing `>` yet (`<abbr` stays). */
const PARTIAL_ANCHOR_TAG = /<(?:\/a?|a(?:\s[^<>]{0,2000})?)?$/i;
const JSON_ANSWER_LITERAL = '{"answer":';
// Safe at two characters because this only runs mid-stream: a clipped guess
// reappears on the next frame, whereas a finished message is never touched.
const MIN_JSON_PARTIAL = 2;

function dropTrailingPartials(text: string): string {
  const withoutMarker = text
    .replace(PARTIAL_CITE_MARKER, "")
    .replace(PARTIAL_ANCHOR_TAG, "");
  const trimmed = withoutMarker.trimEnd();
  for (let len = JSON_ANSWER_LITERAL.length; len >= MIN_JSON_PARTIAL; len -= 1) {
    if (trimmed.endsWith(JSON_ANSWER_LITERAL.slice(0, len))) {
      return trimmed.slice(0, -len).trimEnd();
    }
  }
  return withoutMarker;
}

/** Drop a bare `turn0search1` token unless it sits inside a URL or identifier. */
function stripBareToken(match: string, offset: number, full: string): string {
  const tokenStart = offset + (match.length - match.replace(/^[ \t]+/, "").length);
  const before = full.charAt(tokenStart - 1);
  const after = full.charAt(offset + match.length);
  if ((before && URLISH_CHARS.includes(before)) || (after && URLISH_CHARS.includes(after))) {
    return match;
  }
  return dropMarker(match, offset, full);
}

function stripCitationTokens(text: string, codeSpan: RegExp): string {
  return mapOutsideCode(text, codeSpan, (segment) =>
    segment
      .replace(CITE_MARKER, (match, lead: string, glyph: string, offset: number, full: string) => {
        // "excite turn1view0" is prose, not a marker (no lookbehind: Safari < 16.4).
        if (!lead && !glyph && /[A-Za-z]/.test(full.charAt(offset - 1))) return match;
        return dropMarker(match, offset, full);
      })
      .replace(PRIVATE_USE_CHARS, "")
      .replace(BARE_CITE_TOKEN, stripBareToken)
  );
}

function decodeJsonEscapes(body: string): string {
  const simple: Record<string, string> = { b: "\b", f: "\f", n: "\n", r: "\r", t: "\t" };
  return body.replace(/\\(["\\/bfnrt]|u[0-9a-fA-F]{4})/g, (_m, token: string) =>
    token.startsWith("u") ? String.fromCharCode(parseInt(token.slice(1), 16)) : simple[token] ?? token
  );
}

/** Index just past the string that opens at `quote`, or null if truncated. */
function jsonStringEnd(text: string, quote: number): number | null {
  let index = quote + 1;
  while (index < text.length) {
    const char = text.charAt(index);
    if (char === "\\") {
      index += 2;
      continue;
    }
    if (char === '"') return index + 1;
    index += 1;
  }
  return null;
}

/**
 * Index just past the `}` closing the object at `start`, or null. Scans with
 * string awareness so braces inside the answer text are not mistaken for it.
 */
function objectEnd(text: string, start: number): number | null {
  let depth = 0;
  let index = start;
  while (index < text.length) {
    const char = text.charAt(index);
    if (char === '"') {
      const stringEnd = jsonStringEnd(text, index);
      if (stringEnd === null) return null;
      index = stringEnd;
      continue;
    }
    if (char === "{") depth += 1;
    else if (char === "}") {
      depth -= 1;
      if (depth === 0) return index + 1;
    }
    index += 1;
  }
  return null;
}

/**
 * Index just past the `}` of a JSON object that was encoded twice, or null.
 * There the object's own quotes are `\"` (one backslash) and quotes inside the
 * answer are `\\\"` (three or more), which tells them apart.
 */
function escapedObjectEnd(text: string, start: number): number | null {
  let depth = 0;
  let inString = false;
  let index = start;
  while (index < text.length) {
    const char = text.charAt(index);
    if (char === "\\") {
      let runEnd = index;
      while (text.charAt(runEnd) === "\\") runEnd += 1;
      const quoted = text.charAt(runEnd) === '"';
      if (quoted && runEnd - index === 1) inString = !inString;
      index = runEnd + (quoted ? 1 : 0);
      continue;
    }
    if (!inString) {
      if (char === "{") depth += 1;
      else if (char === "}") {
        depth -= 1;
        if (depth === 0) return index + 1;
      }
    }
    index += 1;
  }
  return null;
}

/** Returns the decoded answer, its references, and where the object ends. */
function readJsonAnswer(
  text: string,
  start: number,
  valueStart: number
): { answer: string; references: string; end: number } | null {
  const end = objectEnd(text, start);
  if (end !== null) {
    try {
      const parsed = JSON.parse(text.slice(start, end));
      if (parsed && typeof parsed.answer === "string") {
        const references = typeof parsed.references === "string" ? parsed.references : "";
        return { answer: parsed.answer, references, end };
      }
    } catch {
      // fall through to salvage
    }
  }

  // Broken or truncated JSON: salvage the answer string and drop the rest, so a
  // half-arrived object never shows up as raw text.
  if (text.charAt(valueStart) !== '"') return null;
  const stringEnd = jsonStringEnd(text, valueStart);
  if (stringEnd === null) {
    return {
      answer: decodeJsonEscapes(text.slice(valueStart + 1)),
      references: "",
      end: text.length,
    };
  }
  return {
    answer: decodeJsonEscapes(text.slice(valueStart + 1, stringEnd - 1)),
    references: "",
    end: Math.max(end ?? text.length, stringEnd),
  };
}

/**
 * Unwraps `{"answer": "..."}` payloads the model appended (or answered with).
 * The cursor only moves forward past text already unwrapped, so a JSON example
 * *inside* an answer is left as content.
 */
function unwrapJsonAnswers(text: string, codeSpan: RegExp): string {
  let result = text;
  let cursor = 0;
  for (let pass = 0; pass < MAX_UNWRAP_PASSES; pass += 1) {
    const spans = codeSpans(result, codeSpan);
    const match = [...result.matchAll(JSON_ANSWER_START)].find((m) => {
      const at = m.index ?? 0;
      return at >= cursor && !spans.some(([from, to]) => at >= from && at < to);
    });
    if (!match) break;
    const at = match.index ?? 0;
    const escapedValue = result.slice(at + match[0].length, at + match[0].length + 2) === '\\"';
    if (match[0].includes("\\") || escapedValue) {
      // The payload was JSON-encoded a second time: undo one level and let the
      // next pass read the now-ordinary object.
      const end = escapedObjectEnd(result, at) ?? result.length;
      result =
        result.slice(0, at) + decodeJsonEscapes(result.slice(at, end)) + result.slice(end);
      continue;
    }
    const span = readJsonAnswer(result, at, at + match[0].length);
    if (!span) break;
    const answer = span.answer.trim();
    let head = result.slice(0, at).trim();
    const tail = result.slice(span.end).trim();
    let keepAnswer = answer;
    if (head && answer.startsWith(head)) head = "";
    else if (answer.length >= 20 && head.includes(answer)) keepAnswer = "";
    let references = span.references.trim();
    if (references && keepAnswer.includes(references)) references = "";
    const body = [keepAnswer, references].filter(Boolean).join("\n\n");
    const kept = [head, body].filter(Boolean).join("\n\n");
    result = [kept, tail].filter(Boolean).join("\n\n");
    cursor = kept.length;
  }
  return result;
}

/**
 * Turns literal `\n` runs and `\"` inside anchor tags into real characters.
 * Narrow enough that `C:\new\folder` and a regex like `\d+\n` survive, but a
 * message whose Markdown was escaped is converted throughout: a half-converted
 * answer (one real newline, one visible `\n`) reads worse than one left alone.
 */
function unescapeLiterals(text: string, codeSpan: RegExp): string {
  if (!text.includes("\\")) return text;
  const isEscapedNewline = (run: string, offset: number, full: string): boolean => {
    const count = run.split("\\n").length - 1;
    if (count >= 2) return true;
    const before = full.charAt(offset - 1);
    const after = full.slice(offset + run.length, offset + run.length + 3);
    if (before && SENTENCE_END.includes(before) && !/^[a-z]/.test(after)) return true;
    return MD_BLOCK_START.test(after);
  };
  return mapOutsideCode(text, codeSpan, (segment) => {
    const withAnchors = segment.replace(ANCHOR_TAG, (tag) =>
      tag.replace(/\\"/g, '"').replace(/\\'/g, "'")
    );
    let escaped = false;
    withAnchors.replace(LITERAL_NEWLINES, (run, offset: number, full: string) => {
      if (isEscapedNewline(run, offset, full)) escaped = true;
      return run;
    });
    if (!escaped) return withAnchors;
    // The segment is escaped Markdown, so convert every run in it.
    return withAnchors.replace(LITERAL_NEWLINES, (run) =>
      "\n".repeat(run.split("\\n").length - 1)
    );
  });
}

function stripTags(text: string): string {
  return text.replace(/<[^>]+>/g, "").trim();
}

function looksLikeUrl(text: string): boolean {
  return /^https?:\/\//i.test(text.trim());
}

export function isStorageOrSignedUrl(url: string | undefined | null): boolean {
  if (!url) return false;
  return STORAGE_HOST_HINT.test(url) || (SIGNED_QUERY_HINT.test(url) && /storage/i.test(url));
}

/**
 * Derive a short human-readable label from a storage URL path, e.g.
 * `.../ba0a9e_House_Bill_5493.pdf` → `House Bill 5493.pdf`
 */
export function labelForStorageUrl(
  url: string,
  fallback = "Uploaded document"
): string {
  try {
    const pathname = new URL(url).pathname;
    const raw = decodeURIComponent(pathname.split("/").filter(Boolean).pop() || "");
    if (!raw) return fallback;

    // Drop leading uuid/hash segments used by chat upload paths. Chat-upload
    // storage paths carry up to two such segments (a random uuid, then the
    // uploader's own user id, which is itself a dash-formatted uuid) before
    // the actual filename, e.g. `{uuid}_{userId}_House_Bill_5493.pdf`.
    const withoutId = raw.replace(/^(?:[a-f0-9-]{8,}_){1,2}/i, "");

    const label = withoutId.replace(/_/g, " ").trim();
    if (label && label.length <= 100 && !looksLikeUrl(label)) {
      return label;
    }
  } catch {
    // fall through
  }
  return fallback;
}

/** Schemes we are willing to turn into a clickable link. */
const ALLOWED_URL_SCHEME = /^(?:https?|mailto):/i;
const ANY_URL_SCHEME = /^[a-z][a-z0-9+.-]*:/i;

/** A relative href, or one with an allowed scheme. */
export function isSafeHref(href: string): boolean {
  // Browsers ignore control characters and spaces inside a scheme ("java\tscript:").
  // eslint-disable-next-line no-control-regex
  const url = String(href || "").replace(/[\u0000-\u0020]/g, "");
  return ALLOWED_URL_SCHEME.test(url) || !ANY_URL_SCHEME.test(url);
}

function toMarkdownLink(label: string, href: string): string {
  const safeLabel = (label || labelForStorageUrl(href)).replace(/[\[\]]/g, "").trim();
  const text = safeLabel || "Uploaded document";
  // A `javascript:`/`data:` href becomes plain text rather than a link.
  if (!isSafeHref(href)) return text;
  return `[${text}](${href})`;
}

/** A web address in text, up to a space, quote, tag or backtick; closing punctuation may trail it. */
const WEB_ADDRESS = /https?:\/\/[^\s<>"`]+/g;
/** A query separator: `&`, `&amp;`, or `&` written as a numeric entity. Never the `&` of another numeric entity such as `&#39;`. */
const AMP = String.raw`(?:&amp;|&#38;|&#x26;|&(?!#(?:\d+|x[0-9a-f]+);))`;
/** `utm_source=openai` with the separator before it and any separators right after it. */
const OPENAI_TRACKING = new RegExp(String.raw`(\?|${AMP})utm_source=openai(${AMP}*)`, "gi");
/**
 * What may follow a whole parameter value: the fragment; a closing bracket;
 * only closing punctuation, emphasis, a table bar or quotes up to the end of
 * the address; another address; or an entity such as `&#39;`. Anything else
 * (`;x=1`, `.com`, `+x`, `_x`) continues the value, so it is not this parameter.
 */
const VALUE_END = /^(?:$|#|[)\]}>]|[.,;:!?*_~|'"‘’“”]+$|[,;]?https?:\/\/|&#(?:\d+|x[0-9a-f]+);)/i;

/** A `#` that starts a fragment, from `start` on; the `#` of `&#39;` does not count. */
function hasFragment(text: string, start: number): boolean {
  for (let at = text.indexOf("#", start); at !== -1; at = text.indexOf("#", at + 1)) {
    if (text[at - 1] !== "&") return true;
  }
  return false;
}

function stripOnce(address: string): string {
  return address.replace(
    OPENAI_TRACKING,
    (found: string, separator: string, after: string, offset: number) => {
      const before = address.slice(0, offset);
      // One match can hold two addresses, as in [address](address).
      const start = Math.max(before.lastIndexOf("http://"), before.lastIndexOf("https://"));
      if (hasFragment(before, start)) return found;
      const valueEnds = VALUE_END.test(address.slice(offset + found.length));
      // A value that only starts with "openai" (openai+x, openai.com) is not this parameter.
      if (!after && !valueEnds) return found;
      // Another parameter follows: keep one separator for it.
      if (after && !valueEnds) return separator;
      return "";
    }
  );
}

/**
 * OpenAI web search adds `utm_source=openai` to the links it cites (PIP-1638).
 * Only that exact parameter goes, and only in a web address's query: other
 * utm_* values belong to the source's own URL, a fragment is the page's own
 * anchor, and text that mentions the parameter is content. With `streaming`,
 * an address that ends the text is left until the rest of it arrives.
 */
export function stripChatTracking(text: string, options: { streaming?: boolean } = {}): string {
  return text.replace(WEB_ADDRESS, (match: string, offset: number) => {
    if (!/utm_source=openai/i.test(match)) return match;
    if (options.streaming && offset + match.length === text.length) return match;
    // A parameter written twice: the first removal can take the separator the second needs.
    let cleaned = match;
    for (let pass = 0; pass < 4; pass++) {
      const next = stripOnce(cleaned);
      if (next === cleaned) break;
      cleaned = next;
    }
    return cleaned;
  });
}

/**
 * Rewrite chat message content so storage URLs never appear as visible raw text.
 * Safe to run on every assistant message before ReactMarkdown.
 */
export function sanitizeChatMarkdown(
  content: string,
  options: { streaming?: boolean } = {}
): string {
  if (!content) return content;

  // 0) Model/tool output the UI should never show: search-tool citation markers,
  // an appended {"answer": ...} JSON payload, and literal \n / \" escapes.
  // Half-arrived markup is only clipped while the stream is open — on a
  // finished message the same text is content, and clipping it would lose it.
  const incoming = options.streaming ? dropTrailingPartials(content) : content;
  const codeSpan = options.streaming ? CODE_SPAN_STREAMING : CODE_SPAN_FINISHED;
  let result = unescapeLiterals(
    unwrapJsonAnswers(stripCitationTokens(incoming, codeSpan), codeSpan),
    codeSpan
  );

  // 1) Well-formed HTML anchors → markdown (with short labels for storage URLs).
  // Code keeps its tags: an answer showing an <a href> sample is content.
  result = mapOutsideCode(result, codeSpan, (segment) =>
    segment.replace(HTML_ANCHOR, (_match, _pre, _q, href, _post, inner) => {
      const text = stripTags(String(inner));
      const label =
        text && !looksLikeUrl(text)
          ? text
          : isStorageOrSignedUrl(href)
            ? labelForStorageUrl(href)
            : text || href;
      return toMarkdownLink(label, href);
    })
  );

  // Steps 2–5 skip code, like steps 1 and 3b: code is content and shows
  // exactly as the model wrote it, a storage address or anchor in it included.
  result = mapOutsideCode(result, codeSpan, (segment) => {
    // 2) Broken HTML anchors that leak signed URLs as literal text
    let text = segment.replace(BROKEN_STORAGE_ANCHOR, (_match, href, maybeLabel) => {
      const label =
        typeof maybeLabel === "string" && maybeLabel.trim() && !looksLikeUrl(maybeLabel)
          ? maybeLabel.trim()
          : labelForStorageUrl(href);
      return toMarkdownLink(label, href);
    });

    // 3) Any leftover literal "<a href=...supabase..." garbage without a usable closing shape
    text = text.replace(STORAGE_ANCHOR_TAG, "");

    // 3b) Whatever anchor markup the passes above could not interpret (unquoted
    // href, no closing tag, an opening tag that never ends) would otherwise
    // render as raw HTML. It goes before the storage passes below: an
    // unfinished tag keeps its storage address as plain text, which step 5
    // then links, so the address is never cut in half.
    text = text
      .replace(LEFTOVER_ANCHOR_TAG, "")
      .replace(UNFINISHED_ANCHOR_OPEN, (tag) => tag.match(STORAGE_URL_IN_TAG)?.[0] ?? "")
      .replace(STRAY_ANCHOR_START, "&lt;$1");

    // 4) Markdown links whose visible label is itself a storage URL (before bare-URL pass)
    text = text.replace(
      /\[(https?:\/\/[^\]]+)\]\((https?:\/\/[^)\s]+)\)/g,
      (_match, labelUrl, href) => {
        if (isStorageOrSignedUrl(labelUrl) || isStorageOrSignedUrl(href)) {
          return toMarkdownLink(labelForStorageUrl(href || labelUrl), href);
        }
        return `[${labelUrl}](${href})`;
      }
    );

    // 5) Bare storage URLs (not already inside a markdown link destination)
    return text.replace(BARE_STORAGE_URL, (url, offset, full) => {
      const before = full.slice(Math.max(0, offset - 2), offset);
      // Skip destinations already written as ](url)
      if (before === "](") return url;
      return toMarkdownLink(labelForStorageUrl(url), url);
    });
  });

  // 6) Tracking the model's web search adds to links. Fenced code (``` or ~~~)
  // and inline code (` or ``) stay as written. Indented code is not detected:
  // here it cannot be told from an indented list line.
  return mapOutsideCode(
    result,
    options.streaming ? TRACKING_CODE_STREAMING : TRACKING_CODE_FINISHED,
    (segment) => stripChatTracking(segment, { streaming: options.streaming })
  );
}

/** Shared Tailwind prose classes for readable assistant chat responses. */
export const CHAT_PROSE_CLASSES = [
  "prose prose-sm max-w-none dark:prose-invert",
  "prose-headings:font-semibold prose-headings:tracking-tight",
  "prose-headings:mt-4 prose-headings:mb-2 first:prose-headings:mt-0",
  "prose-p:my-3 prose-p:leading-relaxed prose-p:text-foreground/90",
  "prose-strong:font-semibold prose-strong:text-foreground",
  "prose-ul:my-3 prose-ol:my-3 prose-li:my-1",
  "prose-blockquote:border-l-primary/40 prose-blockquote:text-muted-foreground",
  "prose-a:text-primary prose-a:font-medium prose-a:no-underline hover:prose-a:underline",
  "prose-code:text-[0.85em] prose-code:font-normal",
  "prose-pre:bg-muted prose-pre:text-foreground",
  "break-words",
].join(" ");
