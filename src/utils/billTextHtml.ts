/**
 * Whether a stored bill document actually holds bill text. Some rows are blank
 * or are a firewall block page the scraper saved instead of the bill
 * (PIP-1307); both should read as "no text yet", not as a frame to scroll.
 */

const MIN_READABLE_CHARS = 20;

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
  const text = visibleHtmlText(html);
  if (text.length < MIN_READABLE_CHARS) return false;
  return !FIREWALL_PAGE.test(text.slice(0, 600));
}
