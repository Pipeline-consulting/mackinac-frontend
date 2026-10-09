/** The URL when it is a real web link; internal paths such as "preservica:1963-2022/…" are not. */
export function httpUrlOrUndefined(url: string | undefined | null): string | undefined {
  const trimmed = (url || '').trim();
  return /^https?:\/\//i.test(trimmed) ? trimmed : undefined;
}

/**
 * Constructs a section-specific URL for Michigan laws and regulations
 * @param source - The source of the document (e.g., "Michigan Compiled Laws", "Michigan Administrative Code")
 * @param sectionNumber - The section number (e.g., "388.1701", "340.101")
 * @param fallbackUrl - The original URL to use if section-specific URL cannot be constructed
 * @returns A section-specific URL or the fallback URL
 */
export function constructSourceUrl(
  source: string | undefined,
  sectionNumber: string | undefined,
  fallbackUrl: string | undefined
): string | undefined {
  // Return fallback if no source or section number
  if (!source || !sectionNumber) {
    return httpUrlOrUndefined(fallbackUrl);
  }

  // Clean up section number (remove extra spaces, handle edge cases)
  const cleanSectionNumber = sectionNumber.trim();
  
  if (!cleanSectionNumber) {
    return httpUrlOrUndefined(fallbackUrl);
  }

  // Handle Michigan Compiled Laws
  if (source === "Michigan Compiled Laws") {
    // Format: https://legislature.mi.gov/Laws/MCL?objectName=MCL-388-1701
    // Replace dots with hyphens for the URL format
    const formattedSection = cleanSectionNumber.replace(/\./g, '-');
    return `https://legislature.mi.gov/Laws/MCL?objectName=MCL-${formattedSection}`;
  }

  // Handle Michigan Administrative Code
  if (source === "Michigan Administrative Code") {
    // Format: https://legislature.mi.gov/Laws/MAC?objectName=R-340-101
    // Replace dots with hyphens for the URL format
    const formattedSection = cleanSectionNumber.replace(/\./g, '-');
    return `https://legislature.mi.gov/Laws/MAC?objectName=R-${formattedSection}`;
  }

  // For all other sources, return the fallback URL
  return httpUrlOrUndefined(fallbackUrl);
}
