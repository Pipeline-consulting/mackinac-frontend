/**
 * rehype plugin that runs after `rehype-raw`. Chat answers are model output
 * (and can quote retrieved documents), so raw HTML in them must not be able to
 * run code or take over the page: an `<iframe srcdoc="<script>…">` runs script
 * in the app's own origin. Plain formatting tags (`<br>`, `<sup>`, tables…)
 * are left alone.
 */

interface HastNode {
  type: string;
  tagName?: string;
  properties?: Record<string, unknown>;
  children?: HastNode[];
}

const UNSAFE_TAGS = new Set([
  "script", "iframe", "frame", "frameset", "object", "embed", "applet",
  "style", "link", "meta", "base",
  "form", "input", "button", "textarea", "select", "option",
  "template", "dialog",
]);

/** Properties whose value is a URL. */
const URL_PROPS = new Set([
  "srcSet",
  "href", "src", "xLinkHref", "action", "formAction", "poster", "data", "background",
]);
const UNSAFE_URL = /^(?:javascript|vbscript|data):/i;
// `srcset` is a comma-separated list ("a.png 1x, javascript:…"); a comma inside
// any other URL ("?fields=id,data:name") is ordinary text.
const UNSAFE_SRCSET = /(?:^|,)(?:javascript|vbscript|data):/i;
const SAFE_DATA_IMAGE = /^data:image\/(?:png|jpe?g|gif|webp);base64,/i;

function isUnsafeProperty(name: string, value: unknown): boolean {
  // Event handlers, an iframe's inline document, and inline style (which can
  // cover the page with a fake form).
  if (/^on/i.test(name) || /^srcdoc$/i.test(name) || name === "style") return true;
  if (!URL_PROPS.has(name) || typeof value !== "string") return false;
  // Browsers ignore tabs, newlines and spaces inside a scheme ("java\tscript:").
  // eslint-disable-next-line no-control-regex
  const url = value.replace(/[\u0000- ]/g, "");
  if (!(name === "srcSet" ? UNSAFE_SRCSET : UNSAFE_URL).test(url)) return false;
  return !(name === "src" && SAFE_DATA_IMAGE.test(url));
}

function clean(node: HastNode): void {
  if (node.type === "element" && node.properties) {
    for (const [name, value] of Object.entries(node.properties)) {
      if (isUnsafeProperty(name, value)) delete node.properties[name];
    }
  }
  if (!node.children) return;
  node.children = node.children.filter(
    (child) =>
      !(child.type === "element" && UNSAFE_TAGS.has((child.tagName ?? "").toLowerCase()))
  );
  node.children.forEach(clean);
}

export default function rehypeStripUnsafeHtml() {
  return (tree: HastNode) => clean(tree);
}
