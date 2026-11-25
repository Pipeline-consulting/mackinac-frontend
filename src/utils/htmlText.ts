/**
 * Plain text in and out of HTML strings, without a DOM: escaping text for
 * `dangerouslySetInnerHTML`, and reading entities as the characters they
 * show. Shared by in-document search (PIP-1381), chat References (PIP-1418)
 * and article bylines (PIP-1426).
 *
 * Tested with node:test, so this file imports nothing.
 */

const HTML_ESCAPES: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

/** Text made safe to place in HTML, as content or as a quoted attribute. */
export function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (char) => HTML_ESCAPES[char]);
}

/**
 * Named entities as the character the page shows. A non-breaking space reads
 * as a space, so a typed space finds it. A Map, not a plain object, so a
 * name such as "&constructor;" or "&toString;" finds nothing instead of an
 * Object.prototype method.
 */
const NAMED_ENTITIES = new Map<string, string>(Object.entries({
  nbsp: " ", amp: "&", lt: "<", gt: ">", quot: '"', apos: "'",
  sect: "§", para: "¶", ndash: "–", mdash: "—", hellip: "…", bull: "•", middot: "·",
  lsquo: "‘", rsquo: "’", sbquo: "‚", ldquo: "“", rdquo: "”", bdquo: "„",
  laquo: "«", raquo: "»", prime: "′", Prime: "″",
  copy: "©", reg: "®", trade: "™", deg: "°", plusmn: "±", times: "×", divide: "÷",
  frac12: "½", frac14: "¼", frac34: "¾", cent: "¢", pound: "£", euro: "€", yen: "¥",
  aacute: "á", Aacute: "Á", eacute: "é", Eacute: "É", iacute: "í", Iacute: "Í",
  oacute: "ó", Oacute: "Ó", uacute: "ú", Uacute: "Ú", agrave: "à", egrave: "è",
  ograve: "ò", acirc: "â", ecirc: "ê", ocirc: "ô", auml: "ä", Auml: "Ä", euml: "ë",
  iuml: "ï", ouml: "ö", Ouml: "Ö", uuml: "ü", Uuml: "Ü", ntilde: "ñ", Ntilde: "Ñ",
  ccedil: "ç", Ccedil: "Ç", szlig: "ß", oslash: "ø", aring: "å",
  ensp: " ", emsp: " ", thinsp: " ", zwnj: "", zwj: "", shy: "",
}));

/** One entity: decimal, hex or named. */
export const ENTITY = /&(?:#(\d{1,7})|#x([0-9a-f]{1,6})|([a-z][a-z0-9]{1,31}));/gi;

/**
 * The character an entity shows, or null when it is not one this table knows
 * (callers then treat it as one opaque unit, never as its letters).
 */
export function entityChar(match: RegExpMatchArray): string | null {
  return charFor(match[1], match[2], match[3]);
}

function charFor(decimal: string | undefined, hex: string | undefined, name: string | undefined): string | null {
  if (name) return NAMED_ENTITIES.get(name) ?? NAMED_ENTITIES.get(name.toLowerCase()) ?? null;
  const code = decimal ? Number(decimal) : parseInt(hex ?? "", 16);
  if (!Number.isFinite(code) || code <= 0 || code > 0x10ffff) return null;
  return code === 0xa0 ? " " : String.fromCodePoint(code);
}

/** Entities read as their characters; an unknown one stays as written. */
export function decodeEntities(text: string): string {
  return text.replace(ENTITY, (whole: string, decimal?: string, hex?: string, name?: string) =>
    charFor(decimal, hex, name) ?? whole
  );
}

/** A stored HTML fragment as plain text: tags dropped, entities decoded. */
export function htmlToText(value: string): string {
  return decodeEntities(value.replace(/<[^>]*>/g, ""));
}
