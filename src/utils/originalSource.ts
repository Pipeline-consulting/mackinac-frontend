/**
 * The original source of a document: its own page or file on the web, as
 * opposed to the app's reader page for it (PIP-896).
 *
 * Tested with node:test, so this file only imports dependency-free modules.
 */
import { constructSourceUrl, httpUrlOrUndefined } from "./urlUtils.ts";

const MCL = "Michigan Compiled Laws";
const MAC = "Michigan Administrative Code";

type Fields = Record<string, unknown> | null | undefined;

/**
 * A web address that is not one of this app's reader pages (a path starting
 * with `/regulation/`, on any host: the app runs under more than one). The
 * backend applies the same rule to the `source_url` it sends.
 */
function originalOrUndefined(value: unknown): string | undefined {
  const url = httpUrlOrUndefined(typeof value === "string" ? value : undefined);
  if (!url) return undefined;
  try {
    return new URL(url).pathname.startsWith("/regulation/") ? undefined : url;
  } catch {
    return undefined;
  }
}

/**
 * The first stored web address among the records, looked up field by field:
 * `source_url`, then `original_url`, then `url`. A stored path that is not a
 * web address (a `preservica:` file, the app's own `/regulation/` page) is
 * skipped.
 */
export function storedOriginalUrl(...records: Fields[]): string | undefined {
  for (const field of ["source_url", "original_url", "url"]) {
    for (const record of records) {
      const url = originalOrUndefined(record?.[field]);
      if (url) return url;
    }
  }
  return undefined;
}

/**
 * The original-source link of a document in the reader or on its own page:
 * the source-specific one when its formatter has it (an AG opinion, a fiscal
 * PDF, a bill file), else the record's stored address, else a legislature page
 * built from an MCL section or MAC rule number. The stored address comes
 * before the built one: it names the exact record ("mcl-206-30b",
 * "mcl-388-1764l-amended"), and it is what chat's Sources list links.
 */
export function documentOriginalUrl(
  chromeUrl: string | undefined,
  content: Fields,
  documentData: Fields
): string | undefined {
  if (chromeUrl) return chromeUrl;
  const stored = storedOriginalUrl(content, documentData);
  if (stored) return stored;
  const text = (value: unknown) => (typeof value === "string" && value ? value : undefined);
  return constructSourceUrl(
    text(documentData?.source) || text(content?.source),
    text(documentData?.section_number) || text(content?.section_number),
    undefined
  );
}

const MCL_LABEL = /^\s*MCL\s+(\d{1,3}\.\d{1,5}[a-z]{0,2})\b/i;
const MAC_LABEL = /^\s*R\s+(\d{1,3}\.\d{1,5}(?:\.\d{1,5}[a-z]?)?)\b/i;

/**
 * Where a chat answer's source can be read in the original. The backend sends
 * it as `metadata.source_url`; a chat saved before it did gets a statute's or
 * rule's legislature page built from its citation label. Undefined when the
 * source has no original to link.
 */
export function originalUrlForChatSource(source: unknown): string | undefined {
  if (!source || typeof source !== "object") return undefined;
  const record = source as Record<string, unknown>;
  const metadata = (record.metadata && typeof record.metadata === "object"
    ? record.metadata
    : {}) as Record<string, unknown>;
  const stored = originalOrUndefined(metadata.source_url);
  if (stored) return stored;

  const kind = String(metadata.source || record.source || "");
  const label = String(metadata.citation_label || "");
  if (kind === MCL) {
    const section = MCL_LABEL.exec(label)?.[1];
    if (section) return constructSourceUrl(MCL, section.toLowerCase(), undefined);
  }
  if (kind === MAC) {
    const rule = MAC_LABEL.exec(label)?.[1];
    if (rule) return constructSourceUrl(MAC, rule, undefined);
  }
  return undefined;
}
