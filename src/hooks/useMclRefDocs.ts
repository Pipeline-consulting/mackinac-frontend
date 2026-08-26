import { useQuery } from "@tanstack/react-query";
import { api, MCL_SOURCE_ID } from "@/lib/api";

/** Refs per bill are few; cap the filter request defensively. */
const MAX_SECTIONS = 50;

/**
 * Resolve bare MCL section numbers ("206.30") to library document ids so
 * bill-detail chips can link to /regulation/{docId}. Sections missing from
 * the corpus are simply absent from the map — callers fall back to the
 * legislature.mi.gov URL.
 */
export function useMclRefDocs(sections: string[]) {
  const capped = sections.slice(0, MAX_SECTIONS);
  return useQuery({
    queryKey: ["mcl-ref-docs", capped],
    enabled: capped.length > 0,
    staleTime: Infinity,
    retry: 1,
    queryFn: async (): Promise<Map<string, string>> => {
      // Backend clamps page_size to 100; ask for the max since several docs
      // can match one section. Unresolved sections fall back to external links.
      const response = await api.getFilteredDocuments(MCL_SOURCE_ID, {
        sections: capped,
        page: 1,
        page_size: 100,
      });
      // Multiple docs can share a section_number (e.g. 206.30a/b scraped as
      // "206.30"); the canonical source_url objectName disambiguates exactly.
      const bySection = new Map<string, string>();
      const exact = new Set<string>();
      for (const doc of response.documents ?? []) {
        const content = doc.content || doc;
        const id = String(content._id ?? doc.id ?? "");
        const sectionNumber = String(
          content.section_number || doc.section_number || ""
        );
        if (!id || !sectionNumber || exact.has(sectionNumber)) continue;
        const objectName = String(content.source_url || "")
          .toLowerCase()
          .split("objectname=")[1];
        const expected = `mcl-${sectionNumber.replace(/\./g, "-").toLowerCase()}`;
        if (objectName === expected) {
          bySection.set(sectionNumber, id);
          exact.add(sectionNumber);
        } else if (!bySection.has(sectionNumber)) {
          bySection.set(sectionNumber, id);
        }
      }
      return bySection;
    },
  });
}
