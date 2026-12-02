import { isSaveableLink } from "@/utils/savedLinks";

/**
 * Opens a link the way a click on it would outside the app (PIP-522): a web
 * page in a new tab, a mailto or tel link in its own app (window.open would
 * leave an empty tab behind). Any other scheme, such as javascript:, is not
 * followed.
 */
export function openLink(href: string) {
  if (isSaveableLink(href)) {
    window.open(href, "_blank", "noopener,noreferrer");
    return;
  }
  try {
    const { protocol } = new URL(href);
    if (protocol === "mailto:" || protocol === "tel:") window.location.assign(href);
  } catch {
    // Not an address.
  }
}
