import { supabase } from "@/integrations/supabase/client";
import { downloadBlob } from "@/utils/downloadBlob";
import { cslItems, zoteroFileName, type ExportLink } from "@/utils/zoteroExport";

const PAGE_SIZE = 1000;

/**
 * A project's saved links with what their captures recorded, oldest first, in
 * one request per page (a join, not one request per link). Paged by id, so a
 * link removed meanwhile cannot make the next page skip one, and until the
 * database's own count is reached, so a lower server row limit is not the end.
 */
async function fetchLinksForExport(projectId: string): Promise<ExportLink[]> {
  const links: ExportLink[] = [];
  let lastId: string | null = null;
  for (;;) {
    let query = supabase
      .from("project_links")
      .select("id, url, title, added_at, url_archives(title, author, published_date)", { count: "exact" })
      .eq("project_id", projectId);
    if (lastId) query = query.gt("id", lastId);
    const { data, error, count } = await query.order("id", { ascending: true }).limit(PAGE_SIZE);
    if (error) throw error;
    for (const row of data) {
      const archive = row.url_archives;
      links.push({
        id: row.id,
        url: row.url,
        title: row.title,
        addedAt: row.added_at,
        archive: archive && {
          title: archive.title,
          author: archive.author,
          publishedDate: archive.published_date,
        },
      });
    }
    // `count` is of the links after `lastId`, this page included.
    if (data.length === 0 || data.length === count) break;
    lastId = data[data.length - 1].id;
  }
  return links.sort((a, b) => Date.parse(a.addedAt) - Date.parse(b.addedAt));
}

/**
 * Saves the project's links as a CSL JSON file for Zotero. Links that are not
 * web addresses are skipped; with none left, no file is saved.
 */
export async function downloadLinksForZotero(
  projectId: string,
  projectTitle: string
): Promise<{ exported: number; skipped: number }> {
  const { items, skipped } = cslItems(await fetchLinksForExport(projectId));
  if (items.length > 0) {
    const json = `${JSON.stringify(items, null, 2)}\n`;
    downloadBlob(new Blob([json], { type: "application/json;charset=utf-8" }), zoteroFileName(projectTitle));
  }
  return { exported: items.length, skipped };
}
