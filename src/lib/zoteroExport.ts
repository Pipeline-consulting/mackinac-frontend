import { supabase } from "@/integrations/supabase/client";
import { api } from "@/lib/api";
import { downloadBlob } from "@/utils/downloadBlob";
import {
  exportItems,
  zoteroFileName,
  type DocumentCitation,
  type ExportDocument,
  type ExportLink,
} from "@/utils/zoteroExport";

const PAGE_SIZE = 1000;
const METADATA_BATCH = 100;

type Page<Row> = { data: Row[] | null; error: unknown; count: number | null };

/**
 * Every row a project has in a table, in one request per page. Paged by id,
 * so a row removed meanwhile cannot make the next page skip one, and until
 * the database's own count is reached, so a lower server row limit is not the
 * end. `count` is of the rows after the last id, this page included.
 */
async function fetchAllById<Row extends { id: string }>(
  fetchPage: (afterId: string | null) => PromiseLike<Page<Row>>
): Promise<Row[]> {
  const rows: Row[] = [];
  let lastId: string | null = null;
  for (;;) {
    const { data, error, count } = await fetchPage(lastId);
    if (error) throw error;
    const page = data ?? [];
    rows.push(...page);
    if (page.length === 0 || page.length === count) break;
    lastId = page[page.length - 1].id;
  }
  return rows;
}

/** A project's saved links with what their captures recorded (a join, not one request per link). */
async function fetchLinksForExport(projectId: string): Promise<ExportLink[]> {
  const rows = await fetchAllById((afterId) => {
    let query = supabase
      .from("project_links")
      .select("id, url, title, added_at, url_archives(title, author, published_date)", { count: "exact" })
      .eq("project_id", projectId);
    if (afterId) query = query.gt("id", afterId);
    return query.order("id", { ascending: true }).limit(PAGE_SIZE);
  });
  return rows.map((row) => {
    const archive = row.url_archives;
    return {
      id: row.id,
      url: row.url,
      title: row.title,
      addedAt: row.added_at,
      archive: archive && {
        title: archive.title,
        author: archive.author,
        publishedDate: archive.published_date,
      },
    };
  });
}

/** A project's linked library documents, as saved when they were linked. */
async function fetchDocumentsForExport(projectId: string): Promise<ExportDocument[]> {
  const rows = await fetchAllById((afterId) => {
    let query = supabase
      .from("project_linked_documents")
      .select("id, doc_id, title, linked_at, section_number, rule_start, rule_end", { count: "exact" })
      .eq("project_id", projectId);
    if (afterId) query = query.gt("id", afterId);
    return query.order("id", { ascending: true }).limit(PAGE_SIZE);
  });
  return rows.map((row) => ({
    id: row.id,
    docId: row.doc_id,
    title: row.title,
    addedAt: row.linked_at,
    sectionNumber: row.section_number,
    ruleStart: row.rule_start,
    ruleEnd: row.rule_end,
  }));
}

/**
 * What the library holds about each record: its address, date, authors and
 * code or rule number. The records are in Mongo, and the Supabase copy lacks
 * some, so the API is asked, in batches. A record it cannot find is simply
 * absent from the answer.
 */
async function fetchCitations(docIds: readonly (string | null)[]): Promise<Map<string, DocumentCitation>> {
  const ids = [...new Set(docIds.filter((id): id is string => !!id))];
  const batches: string[][] = [];
  for (let start = 0; start < ids.length; start += METADATA_BATCH) {
    batches.push(ids.slice(start, start + METADATA_BATCH));
  }
  const found = await Promise.all(batches.map((batch) => api.getDocumentsMetadata(batch)));
  return new Map(found.flat().map((record) => [record.id, record]));
}

/**
 * Saves the project's saved links and linked library documents as a CSL JSON
 * file for Zotero. Links that are not web addresses are skipped, copies of
 * one source are combined, and with nothing left no file is saved. Any failed
 * request stops the export before a file is made.
 */
export async function downloadProjectForZotero(
  projectId: string,
  projectTitle: string
): Promise<{ exported: number; skipped: number; combined: number }> {
  // The library is asked as soon as the documents are known, not after the links too.
  const [links, [documents, citations]] = await Promise.all([
    fetchLinksForExport(projectId),
    fetchDocumentsForExport(projectId).then(
      async (docs) => [docs, await fetchCitations(docs.map((doc) => doc.docId))] as const
    ),
  ]);
  const { items, skipped, combined } = exportItems(links, documents, citations);
  if (items.length > 0) {
    const json = `${JSON.stringify(items, null, 2)}\n`;
    downloadBlob(new Blob([json], { type: "application/json;charset=utf-8" }), zoteroFileName(projectTitle));
  }
  return { exported: items.length, skipped, combined };
}
