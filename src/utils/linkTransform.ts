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
    
    // List of your own domains
    const internalDomains = [
      'mackinac-center.pipeline.app',
      'research.mackinac.org',
      'mackinac.org',
      'lovableproject.com',  // Lovable preview domains
      'lovable.app',         // Lovable hosted domains
    ];
    
    // If it's one of your internal domains, convert to relative path
    if (internalDomains.some(domain => url.hostname.includes(domain))) {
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
 * Extracts MCL section number from legislature.mi.gov URLs.
 * Handles URLs like: https://legislature.mi.gov/doc.aspx?mcl-28-421
 * 
 * @param url - The URL to parse
 * @returns The section number (e.g., "28.421") or null if not a legislature URL
 */
export function extractMCLSectionFromLegislatureUrl(url: string): string | null {
  try {
    const urlObj = new URL(url);
    if (!urlObj.hostname.includes('legislature.mi.gov')) return null;
    
    // Check for mcl-XX-XXX format in the URL (common pattern)
    const fullUrl = url.toLowerCase();
    const mclMatch = fullUrl.match(/mcl-(\d+)-(\d+[a-z]?)/i);
    if (mclMatch) {
      return `${mclMatch[1]}.${mclMatch[2]}`;
    }
    
    // Check objectName parameter
    const objectName = urlObj.searchParams.get('objectName');
    if (objectName) {
      const objMatch = objectName.match(/^MCL-(.+)$/i);
      if (objMatch) {
        // Convert hyphens back to dots: 28-421 → 28.421
        return objMatch[1].replace(/-/g, '.');
      }
    }
    
    return null;
  } catch {
    return null;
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

