import { useMemo } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { api, MCL_SOURCE_ID } from "@/lib/api";
import {
  extractMclSections,
  normalizeMclSection,
  splitStoppedAnswer,
  type MclDocs,
  type MclResolution,
} from "@/utils/mclReferences";
import { sanitizeChatMarkdown } from "@/utils/chatMarkdown";
import { createMclLookup } from "@/utils/mclLookup";

/** Refs per bill are few; cap the filter request defensively. */
const MAX_SECTIONS = 50;
/** The backend's page size cap. */
const PAGE_SIZE = 100;
/** Pages read per chunk, as a guard against a runaway match count. */
const MAX_PAGES = 10;

/**
 * Look up the library records for bare MCL section numbers ("206.30"). A
 * section the corpus does not hold is absent from the result.
 *
 * Multiple docs can share a section_number (e.g. 206.30a/b scraped as
 * "206.30"); the canonical source_url objectName picks the one to link, and
 * every record id is kept so a correct link to another copy is not "fixed".
 * Backend clamps page_size to 100, so large lists go in chunks and every page
 * of a chunk is read: stopping at the first page would report the rest of the
 * chunk's sections as missing.
 */
export async function resolveMclSections(
  sections: string[],
  chunkSize = MAX_SECTIONS
): Promise<Map<string, MclResolution>> {
  const ids = new Map<string, Set<string>>();
  const chosen = new Map<string, string>();
  const exact = new Set<string>();

  const chunks: string[][] = [];
  for (let i = 0; i < sections.length; i += chunkSize) {
    chunks.push(sections.slice(i, i + chunkSize));
  }
  const fetchChunk = async (chunk: string[]) => {
    const first = await api.getFilteredDocuments(MCL_SOURCE_ID, {
      sections: chunk,
      page: 1,
      page_size: PAGE_SIZE,
    });
    const pages = Math.min(first.total_pages ?? 1, MAX_PAGES);
    const rest = await Promise.all(
      Array.from({ length: Math.max(0, pages - 1) }, (_, i) =>
        api.getFilteredDocuments(MCL_SOURCE_ID, {
          sections: chunk,
          page: i + 2,
          page_size: PAGE_SIZE,
        })
      )
    );
    return [first, ...rest];
  };
  const responses = (await Promise.all(chunks.map(fetchChunk))).flat();

  for (const response of responses) {
    for (const doc of response.documents ?? []) {
      const content = doc.content || doc;
      const id = String(content._id ?? doc.id ?? "");
      const sectionNumber = String(
        content.section_number || doc.section_number || ""
      );
      if (!id || !sectionNumber) continue;
      const known = ids.get(sectionNumber) ?? new Set<string>();
      known.add(id);
      ids.set(sectionNumber, known);
      if (exact.has(sectionNumber)) continue;
      const objectName = String(content.source_url || "")
        .toLowerCase()
        .split("objectname=")[1];
      const expected = `mcl-${sectionNumber.replace(/\./g, "-").toLowerCase()}`;
      if (objectName === expected) {
        chosen.set(sectionNumber, id);
        exact.add(sectionNumber);
      } else if (!chosen.has(sectionNumber)) {
        chosen.set(sectionNumber, id);
      }
    }
  }

  const result = new Map<string, MclResolution>();
  for (const [section, docId] of chosen) {
    result.set(section, { docId, docIds: ids.get(section) ?? new Set([docId]) });
  }
  return result;
}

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
      const resolved = await resolveMclSections(capped);
      return new Map(
        [...resolved].map(([section, { docId }]) => [section, docId] as const)
      );
    },
  });
}

// ---------------------------------------------------------------------------
// Chat answers (PIP-1420)
// ---------------------------------------------------------------------------

/** A chat can name a few hundred sections; look up at most this many. */
const MAX_CHAT_SECTIONS = 300;
/** Sections per request: several records can share one section number. */
const CHAT_CHUNK = 25;

const EMPTY_DOCS: MclDocs = new Map();

/** Every section looked up this session, shared by every chat on the page. */
const mclLookup = createMclLookup(
  (sections) => resolveMclSections(sections, CHAT_CHUNK),
  (section) => console.warn(`[PIP-1420] MCL ${section} is not in the corpus; left unlinked`)
);

/**
 * The record for each MCL section an answer names, for `linkMclReferences`.
 * Sections not yet looked up (or whose lookup failed) are absent, which leaves
 * their text as the agent wrote it. A section the corpus does not hold is `null`
 * and is logged once.
 */
export function useMclSectionDocs(sections: string[]): MclDocs {
  const key = [...new Set(sections.map(normalizeMclSection))]
    .sort()
    .slice(0, MAX_CHAT_SECTIONS)
    .join("|");

  const { data, isError } = useQuery({
    queryKey: ["mcl-section-docs", key],
    enabled: key !== "",
    staleTime: Infinity,
    retry: 1,
    // New answers add sections; keep the links already made while they load.
    placeholderData: keepPreviousData,
    queryFn: async (): Promise<MclDocs> => {
      const wanted = key.split("|");
      await mclLookup.lookUp(wanted);
      return mclLookup.knownDocs(wanted);
    },
  });

  // A failed lookup for a new answer must not take away the links earlier
  // answers already have: fall back to what this session has resolved.
  // Memoized so the linked-text cache keyed on this map keeps working.
  const fallback = useMemo(
    () => (key && isError ? mclLookup.knownDocs(key.split("|")) : EMPTY_DOCS),
    [key, isError]
  );
  return data ?? fallback;
}

export interface MclChatMessage {
  id: string;
  sender?: string;
  content?: string;
  streamingAnswer?: string;
  isStreaming?: boolean;
  /** Stopped by the reader: the last word may be cut off (PIP-1415). */
  stopped?: boolean;
}

const sectionsByMessage = new Map<string, { text: string; stopped: boolean; sections: string[] }>();

/** The sections named by a finished answer, cached per message and text. */
function sectionsOf(message: MclChatMessage): string[] {
  const text = message.streamingAnswer || message.content || "";
  const stopped = message.stopped === true;
  const cached = sectionsByMessage.get(message.id);
  if (cached && cached.text === text && cached.stopped === stopped) return cached.sections;
  const scanned = stopped ? splitStoppedAnswer(text)[0] : text;
  const sections = extractMclSections(sanitizeChatMarkdown(scanned));
  if (sectionsByMessage.size > 2000) sectionsByMessage.clear();
  sectionsByMessage.set(message.id, { text, stopped, sections });
  return sections;
}

/**
 * Lookups for every finished assistant answer in a chat. An answer that is
 * still streaming is left out: its text is partial ("MCL 333.22" could be the
 * start of another section) and is linked once it finishes.
 */
export function useMclDocsForMessages(messages: readonly MclChatMessage[]): MclDocs {
  const sections: string[] = [];
  for (const message of messages) {
    if (message.sender && message.sender !== "ai") continue;
    if (message.isStreaming) continue;
    sections.push(...sectionsOf(message));
  }
  return useMclSectionDocs(sections);
}
