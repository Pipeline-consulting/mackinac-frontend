import React from 'react';

/**
 * Highlights search terms within text by wrapping matches in <mark> tags
 * @param text - The text to search within
 * @param searchQuery - The search term to highlight
 * @param matchIndexOffset - The starting index for this text block's matches (for tracking global match index)
 * @param currentMatchIndex - The currently active match index (for highlighting the active one)
 * @returns JSX with highlighted portions
 */
export function highlightSearchTerm(
  text: string, 
  searchQuery: string,
  matchIndexOffset: number = 0,
  currentMatchIndex: number = -1
): React.ReactNode {
  if (!searchQuery || !text) {
    return text;
  }

  const regex = new RegExp(`(${searchQuery.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'gi');
  const parts = text.split(regex);

  let matchCounter = matchIndexOffset;

  return (
    <>
      {parts.map((part, index) => {
        // With a single capturing group, split() puts matches at odd indices
        if (index % 2 === 1) {
          const thisMatchIndex = matchCounter;
          matchCounter++;
          const isActive = thisMatchIndex === currentMatchIndex;

          return (
            <mark
              key={index}
              data-search-match={thisMatchIndex}
              className={`${isActive ? 'bg-amber-400 dark:bg-amber-600' : 'bg-yellow-200 dark:bg-yellow-900'}`}
            >
              {part}
            </mark>
          );
        }
        return <React.Fragment key={index}>{part}</React.Fragment>;
      })}
    </>
  );
}

/**
 * Counts the number of search matches in a text
 */
export function countSearchMatches(text: string, searchQuery: string): number {
  if (!searchQuery || !text) return 0;
  const regex = new RegExp(searchQuery.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
  const matches = text.match(regex);
  return matches?.length || 0;
}

/**
 * Scrolls to the currently active search match
 */
export function scrollToMatch(matchIndex: number): void {
  const element = document.querySelector(`[data-search-match="${matchIndex}"]`);
  if (element) {
    element.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }
}
