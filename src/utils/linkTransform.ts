/**
 * Normalizes internal app links to be domain-agnostic by converting absolute URLs
 * to relative paths, while preserving external links (like legislature.mi.gov) unchanged.
 * 
 * @param href - The href attribute from a link
 * @returns A normalized href (relative path for internal links, unchanged for external)
 */
export function normalizeInternalLinks(href: string | undefined): string | undefined {
  if (!href) return href;
  
  try {
    const url = new URL(href);
    
    // List of your own domains
    const internalDomains = [
      'mackinac-center.pipeline.app',
      'research.mackinac.org',
      'mackinac.org'
    ];
    
    // If it's one of your internal domains, convert to relative path
    if (internalDomains.some(domain => url.hostname.includes(domain))) {
      return url.pathname + url.search + url.hash;
    }
    
    // Otherwise return unchanged (external links like legislature.mi.gov)
    return href;
  } catch (e) {
    // If it's not a valid URL (already relative or malformed), return as-is
    return href;
  }
}

