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

/**
 * Normalizes links within HTML strings to be domain-agnostic and ensures external links
 * open in new tabs. This is used for processing backend-generated HTML content.
 * 
 * @param html - HTML string containing anchor tags
 * @returns Transformed HTML with normalized links
 */
export function normalizeLinksInHTML(html: string | undefined): string {
  if (!html) return '';
  
  // Create a temporary div to parse HTML
  const tempDiv = document.createElement('div');
  tempDiv.innerHTML = html;
  
  // Find all anchor tags
  const links = tempDiv.querySelectorAll('a');
  
  links.forEach(link => {
    const href = link.getAttribute('href');
    const normalizedHref = normalizeInternalLinks(href);
    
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

