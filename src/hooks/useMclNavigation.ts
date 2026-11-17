import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";

/** Chapters change only when the corpus is synced. */
const STALE_TIME = 10 * 60 * 1000;

/**
 * The sections before and after one in its chapter (PIP-1562). `data` is null
 * when the section is not in the library; the control then shows nothing.
 */
export function useMclSectionNeighbors(sectionNumber: string | undefined, docId?: string) {
  return useQuery({
    queryKey: ["mcl-section-neighbors", sectionNumber, docId ?? null],
    queryFn: () => api.getMclSectionNeighbors(sectionNumber as string, docId),
    enabled: Boolean(sectionNumber),
    staleTime: STALE_TIME,
    retry: 1,
  });
}

/** Every section of a chapter, read when the reader opens it (PIP-1562). */
export function useMclChapter(chapter: string | undefined) {
  return useQuery({
    queryKey: ["mcl-chapter", chapter],
    queryFn: () => api.getMclChapter(chapter as string),
    enabled: Boolean(chapter),
    staleTime: STALE_TIME,
    retry: 1,
  });
}
