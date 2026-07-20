/**
 * Chat markdown helpers: readable storage-link labels and defense-in-depth
 * cleanup when models emit bare signed URLs or broken HTML anchors.
 */

const STORAGE_HOST_HINT = /supabase\.co\/storage|\/object\/(?:sign|public)\//i;
const SIGNED_QUERY_HINT = /[?&](?:token|signature)=/i;

/** Matches http(s) URLs that look like Supabase (or similar) storage/signed links. */
const BARE_STORAGE_URL =
  /https?:\/\/[^\s<>[\]()"']+(?:supabase\.co\/storage|\/object\/(?:sign|public)\/)[^\s<>[\]()"']*/gi;

/** Well-formed HTML anchors. */
const HTML_ANCHOR =
  /<a\b([^>]*)\bhref\s*=\s*(["'])(.*?)\2([^>]*)>([\s\S]*?)<\/a>/gi;

/**
 * Malformed / truncated HTML anchors that still contain a storage URL.
 * Models sometimes mangle long JWTs, leaving raw `<a href=...>` visible in the body.
 */
const BROKEN_STORAGE_ANCHOR =
  /<a\b[\s\S]{0,4000}?(https?:\/\/[^\s<>"']*supabase\.co\/storage\/[^\s<>"']*)[\s\S]{0,500}?(?:>\s*([^<\n]{1,200})(?:<\/a>)?|<\/a>)/gi;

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

function toMarkdownLink(label: string, href: string): string {
  const safeLabel = (label || labelForStorageUrl(href)).replace(/[\[\]]/g, "").trim();
  return `[${safeLabel || "Uploaded document"}](${href})`;
}

/**
 * Rewrite chat message content so storage URLs never appear as visible raw text.
 * Safe to run on every assistant message before ReactMarkdown.
 */
export function sanitizeChatMarkdown(content: string): string {
  if (!content) return content;

  let result = content;

  // 1) Well-formed HTML anchors → markdown (with short labels for storage URLs)
  result = result.replace(HTML_ANCHOR, (_match, _pre, _q, href, _post, inner) => {
    const text = stripTags(String(inner));
    const label =
      text && !looksLikeUrl(text)
        ? text
        : isStorageOrSignedUrl(href)
          ? labelForStorageUrl(href)
          : text || href;
    return toMarkdownLink(label, href);
  });

  // 2) Broken HTML anchors that leak signed URLs as literal text
  result = result.replace(BROKEN_STORAGE_ANCHOR, (_match, href, maybeLabel) => {
    const label =
      typeof maybeLabel === "string" && maybeLabel.trim() && !looksLikeUrl(maybeLabel)
        ? maybeLabel.trim()
        : labelForStorageUrl(href);
    return toMarkdownLink(label, href);
  });

  // 3) Any leftover literal "<a ...supabase..." garbage without a usable closing shape
  result = result.replace(
    /<a\b[^>]{0,4000}supabase\.co\/storage[^>]{0,500}>/gi,
    () => ""
  );

  // 4) Markdown links whose visible label is itself a storage URL (before bare-URL pass)
  result = result.replace(
    /\[(https?:\/\/[^\]]+)\]\((https?:\/\/[^)\s]+)\)/g,
    (_match, labelUrl, href) => {
      if (isStorageOrSignedUrl(labelUrl) || isStorageOrSignedUrl(href)) {
        return toMarkdownLink(labelForStorageUrl(href || labelUrl), href);
      }
      return `[${labelUrl}](${href})`;
    }
  );

  // 5) Bare storage URLs (not already inside a markdown link destination)
  result = result.replace(BARE_STORAGE_URL, (url, offset, full) => {
    const before = full.slice(Math.max(0, offset - 2), offset);
    // Skip destinations already written as ](url)
    if (before === "](") return url;
    return toMarkdownLink(labelForStorageUrl(url), url);
  });

  return result;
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
