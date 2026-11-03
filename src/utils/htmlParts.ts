/**
 * Split an HTML string into comments, tags and text, with positions (PIP-1381).
 *
 * The in-document search and the statute linker both need to walk an HTML
 * document without touching tags or attributes. This is the one copy of that
 * split; each caller decides which tags to skip and where a match may cross.
 */
export interface HtmlTag {
  name: string;
  closing: boolean;
  selfClosing: boolean;
}

export interface HtmlPart {
  kind: "comment" | "tag" | "text";
  value: string;
  start: number;
  end: number;
  /** Set on a tag part, when it looks like `<name ...>`. */
  tag?: HtmlTag;
}

const HTML_PART = /(<!--[\s\S]*?-->)|(<[^>]*>)|([^<]+)/g;

export function parseHtmlTag(tag: string): HtmlTag | null {
  const found = /^<(\/?)\s*([A-Za-z][\w:-]*)/.exec(tag);
  if (!found) return null;
  return {
    name: found[2].toLowerCase(),
    closing: found[1] === "/",
    selfClosing: /\/\s*>$/.test(tag),
  };
}

export function htmlParts(html: string): HtmlPart[] {
  const parts: HtmlPart[] = [];
  for (const match of html.matchAll(HTML_PART)) {
    const [value, comment, tag] = match;
    const start = match.index ?? 0;
    const end = start + value.length;
    if (comment) {
      parts.push({ kind: "comment", value, start, end });
    } else if (tag) {
      const parsed = parseHtmlTag(tag);
      parts.push({ kind: "tag", value, start, end, ...(parsed ? { tag: parsed } : {}) });
    } else {
      parts.push({ kind: "text", value, start, end });
    }
  }
  return parts;
}
