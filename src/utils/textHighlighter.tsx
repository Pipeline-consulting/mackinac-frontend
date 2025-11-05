import React from 'react';

/**
 * Highlights search terms within text by wrapping matches in <mark> tags
 * @param text - The text to search within
 * @param searchQuery - The search term to highlight
 * @returns JSX with highlighted portions
 */
export function highlightSearchTerm(text: string, searchQuery: string): React.ReactNode {
  if (!searchQuery || !text) {
    return text;
  }

  const regex = new RegExp(`(${searchQuery.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'gi');
  const parts = text.split(regex);

  return (
    <>
      {parts.map((part, index) => 
        regex.test(part) ? (
          <mark key={index} className="bg-yellow-200 dark:bg-yellow-900">
            {part}
          </mark>
        ) : (
          <React.Fragment key={index}>{part}</React.Fragment>
        )
      )}
    </>
  );
}
