/** Hosts that serve this app. Their links are converted to relative paths in the UI. */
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

/** A host whose `/regulation` and `/document` links belong to this app. */
export function isAppHost(hostname: string): boolean {
  const host = hostname.toLowerCase();
  if (LOOPBACK_HOSTS.has(host)) return true;
  const pageHost = pageHostname()?.toLowerCase();
  if (pageHost && host === pageHost) return true;
  return INTERNAL_DOMAINS.some(domain => host.includes(domain));
}

/**
 * Normalizes internal app links to be domain-agnostic by converting absolute URLs
 * to relative paths, while preserving external links (like legislature.mi.gov) unchanged.
 * 
 * @param href - The href attribute from a link
 * @returns A normalized href (relative path for internal links, unchanged for external)
 */
export function normalizeInternalLinks(href: string | undefined, conversationId?: string): string | undefined {
  if (!href) return href;
  
  try {
    const url = new URL(href);
    
    // If it's one of your internal domains, convert to relative path
    if (isAppHost(url.hostname)) {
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

