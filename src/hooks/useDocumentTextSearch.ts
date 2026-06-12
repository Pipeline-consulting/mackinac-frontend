import { useState, useCallback } from "react";

export function useDocumentTextSearch(initialQuery = "") {
  const [searchQuery, setSearchQueryState] = useState(initialQuery);
  const [matchCount, setMatchCount] = useState(0);
  const [currentMatchIndex, setCurrentMatchIndex] = useState(0);

  const setSearchQuery = useCallback((query: string) => {
    setSearchQueryState(query);
    setCurrentMatchIndex(0);
  }, []);

  const clear = useCallback(() => {
    setSearchQueryState("");
    setCurrentMatchIndex(0);
    setMatchCount(0);
  }, []);

  const next = useCallback(() => {
    setCurrentMatchIndex((prev) =>
      prev < matchCount - 1 ? prev + 1 : 0
    );
  }, [matchCount]);

  const previous = useCallback(() => {
    setCurrentMatchIndex((prev) =>
      prev > 0 ? prev - 1 : matchCount - 1
    );
  }, [matchCount]);

  return {
    searchQuery,
    matchCount,
    currentMatchIndex,
    setSearchQuery,
    setMatchCount,
    setCurrentMatchIndex,
    clear,
    next,
    previous,
  };
}
