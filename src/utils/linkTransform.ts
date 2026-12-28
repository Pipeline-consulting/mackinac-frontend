/** The Mackinac Center's own domains, the app's hosts among them. */
export const INTERNAL_DOMAINS = [
  'mackinac-center.pipeline.app',
  'research.mackinac.org',
  'mackinac.org'
];

/** Loopback names the local API stamps into citation links. Exact, so `localhost.evil.com` stays external. */
const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1']);

function pageHostname(): string | undefined {
  if (typeof globalThis.location === 'undefined') return undefined;
  return globalThis.location.hostname;
}

/** Hosts that serve this app. Their links are converted to relative paths in the UI. */
const APP_HOSTS = ['mackinac-center.pipeline.app', 'research.mackinac.org'];

/** A host that serves this app. */
export function isAppHost(hostname: string): boolean {
  const host = hostname.toLowerCase();
  if (LOOPBACK_HOSTS.has(host)) return true;
  const pageHost = pageHostname()?.toLowerCase();
  if (pageHost && host === pageHost) return true;
  return APP_HOSTS.some(domain => host.includes(domain));
}

/**
 * The Mackinac Center's public site: every mackinac.org host that does not
 * serve the app. It holds articles.
 */
const PUBLIC_SITE_HOST = /(^|\.)mackinac\.org$/i;
/** App pages an answer may link on the public site's hosts; anything else there is an article. */
const APP_PATH = /^\/(regulation|document|library|chat)(\/|$)/i;

// shortcut: trusts the id's shape, not the host, so another site's /document/<uuid> page opens in the app; list the app's hosts if one turns up.
/**
 * The app's reader page for a document (a Mongo or UUID id), on any host: the
 * backend writes its own `FRONTEND_URL` into links, and a saved answer keeps the
 * host it was made on, so the app's other hosts must open it too (PIP-1713).
 */
const DOCUMENT_PAGE = /^\/(regulation|document)\/([0-9a-f]{24}|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\/?$/i;

/** The app's reader page for a document, whatever host the link names (PIP-1713). */
export function isAppDocumentPath(pathname: string): boolean {
  return DOCUMENT_PAGE.test(pathname);
}

/** A URL that opens in this app, not a public-site article (PIP-660) or a stored file. */
function isAppUrl(url: URL): boolean {
  // On the local stack the storage API shares the app's host name (PIP-1626).
  if (url.pathname.startsWith('/storage/v1/')) return false;
  return (
    isAppHost(url.hostname) ||
    isAppDocumentPath(url.pathname) ||
    (PUBLIC_SITE_HOST.test(url.hostname) && APP_PATH.test(url.pathname))
  );
}

/**
 * Normalizes internal app links to be domain-agnostic by converting absolute URLs
 * to relative paths, while preserving external links (like legislature.mi.gov, or an
 * article on www.mackinac.org) unchanged.
 * 
 * @param href - The href attribute from a link
 * @returns A normalized href (relative path for internal links, unchanged for external)
 */
export function normalizeInternalLinks(href: string | undefined, conversationId?: string): string | undefined {
  if (!href) return href;
  
  try {
    const url = new URL(href);
    
    // If it's a page of this app, convert to relative path
    if (isAppUrl(url)) {
      let relativePath = url.pathname + url.search + url.hash;
      
      // If we have a conversation ID and the URL doesn't already have one, append it along with from=chat
      if (conversationId && !relativePath.includes('conversation=')) {
        const separator = relativePath.includes('?') ? '&' : '?';
        relativePath += `${separator}conversation=${conversationId}&from=chat`;
      }
      
      return relativePath;
    }
    
    // Otherwise return unchanged (external links like legislature.mi.gov)
    return href;
  } catch (e) {
    // If it's not a valid URL (already relative or malformed), return as-is
    return href;
  }
}

/**
 * Normalizes links within HTML strings to be domain-agnostic and ensures external links
 * open in new tabs. This is used for processing backend-generated HTML content.
 * 
 * @param html - HTML string containing anchor tags
 * @returns Transformed HTML with normalized links
 */
export function normalizeLinksInHTML(html: string | undefined, conversationId?: string): string {
  if (!html) return '';
  
  // Create a temporary div to parse HTML
  const tempDiv = document.createElement('div');
  tempDiv.innerHTML = html;
  
  // Find all anchor tags
  const links = tempDiv.querySelectorAll('a');
  
  links.forEach(link => {
    const href = link.getAttribute('href');
    const normalizedHref = normalizeInternalLinks(href, conversationId);
    
    if (normalizedHref) {
      link.setAttribute('href', normalizedHref);
    }
    
    // Ensure external links (not internal relative paths) open in new tab
    if (normalizedHref && !normalizedHref.startsWith('/') && !normalizedHref.startsWith('#')) {
      link.setAttribute('target', '_blank');
      link.setAttribute('rel', 'noopener noreferrer');
    }
  });
  
  return tempDiv.innerHTML;
}

