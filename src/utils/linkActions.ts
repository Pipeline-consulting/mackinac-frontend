/**
 * The small menu that opens when a link inside a saved resource is clicked
 * (PIP-522): where it goes on screen, and the title a saved link gets.
 *
 * Tested with node:test, so this file imports nothing.
 */

export interface Point {
  x: number;
  y: number;
}

export interface Size {
  width: number;
  height: number;
}

/** The gap kept to the screen's edge, and between the click and the menu. */
const MARGIN = 8;

/**
 * Where the menu's top-left corner goes: centred under the click, below it
 * when there is room and above it when not, and never outside the viewport.
 */
export function menuPosition(anchor: Point, menu: Size, viewport: Size): { left: number; top: number } {
  const left = Math.min(Math.max(anchor.x - menu.width / 2, MARGIN), Math.max(viewport.width - menu.width - MARGIN, MARGIN));
  const below = anchor.y + MARGIN;
  const above = anchor.y - menu.height - MARGIN;
  const fitsBelow = below + menu.height + MARGIN <= viewport.height;
  const top = fitsBelow ? below : Math.max(above, MARGIN);
  return { left, top };
}

/**
 * A web address found in running text, without the punctuation that ends the
 * sentence or the list item: "see https://example.com/page." is the page, not
 * "page.". Saved as a project link, the wrong address would be kept.
 */
export function withoutTrailingPunctuation(address: string): string {
  return address.replace(/[.,;:!?]+$/, "");
}

/**
 * The id a jump link ("#notes") points at, decoded: "" for a bare "#". An
 * address that does not decode is used as written.
 */
export function fragmentId(href: string): string {
  const raw = href.startsWith("#") ? href.slice(1) : href;
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

/**
 * Starts `start` for `key` unless one is already running, in which case the
 * caller joins it. A link saved again while its first save is still on its
 * way (the menu was put away and opened again) is then added once.
 */
export function joinInFlight<T>(
  running: Map<string, Promise<T>>,
  key: string,
  start: () => Promise<T>
): { result: Promise<T>; joined: boolean } {
  const current = running.get(key);
  if (current) return { result: current, joined: true };
  const result = start().finally(() => running.delete(key));
  running.set(key, result);
  return { result, joined: false };
}

const MAX_TITLE_LENGTH = 200;

/**
 * A link's text as a resource title: whitespace closed up, and cut when the
 * link wraps a whole card of text. Empty when the link has no text (an image
 * link) or its text is just its address (`addresses`: as written and as the
 * browser resolved it), so the saved link is titled by its full address and
 * never by one cut short.
 */
export function linkTitle(text: string | null | undefined, ...addresses: (string | null | undefined)[]): string {
  const clean = (text ?? "").replace(/\s+/g, " ").trim();
  const bare = (address: string) => address.trim().replace(/\/+$/, "");
  if (addresses.some((address) => address && bare(address) === bare(clean))) return "";
  return clean.length > MAX_TITLE_LENGTH ? `${clean.slice(0, MAX_TITLE_LENGTH - 1).trimEnd()}…` : clean;
}
