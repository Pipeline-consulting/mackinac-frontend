import { supabase } from "@/integrations/supabase/client";
import { buildCslJson, zoteroFileName, type ExportArchive, type ExportLink } from "@/utils/zoteroExport";

// One page of rows; PostgREST returns at most this many per request.
const PAGE_SIZE = 1000;

interface LinkRow {
  id: string;
  url: string;
  title: string;
  added_at: string;
  url_archives: ArchiveRow | ArchiveRow[] | null;
}

interface ArchiveRow {
  title: string | null;
  author: string | null;
  published_date: string | null;
  description: string | null;
}

function toExportLink(row: LinkRow): ExportLink {
  const archive = Array.isArray(row.url_archives) ? row.url_archives[0] : row.url_archives;
  const exportArchive: ExportArchive | null = archive
    ? {
        title: archive.title,
        author: archive.author,
        publishedDate: archive.published_date,
        description: archive.description,
      }
    : null;
  return { id: row.id, url: row.url, title: row.title, addedAt: row.added_at, archive: exportArchive };
}

/**
 * A project's saved links with what their captures recorded, in one request
 * per page (a join, not one request per link). Oldest first; the id keeps the
 * order the same across pages.
 */
export async function fetchLinksForExport(projectId: string): Promise<ExportLink[]> {
  const links: ExportLink[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await supabase
      .from("project_links")
      .select("id, url, title, added_at, url_archives(title, author, published_date, description)")
      .eq("project_id", projectId)
      .order("added_at", { ascending: true })
      .order("id", { ascending: true })
      .range(from, from + PAGE_SIZE - 1);
    if (error) throw error;
    const rows = (data ?? []) as unknown as LinkRow[];
    links.push(...rows.map(toExportLink));
    if (rows.length < PAGE_SIZE) return links;
  }
}

/** Saves the project's links as a CSL JSON file for Zotero; returns how many links it holds (0: no file). */
export async function downloadLinksForZotero(projectId: string, projectTitle: string): Promise<number> {
  const links = await fetchLinksForExport(projectId);
  if (links.length === 0) return 0;
  const blob = new Blob([buildCslJson(links)], { type: "application/json;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = zoteroFileName(projectTitle);
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  // Some browsers start the download after the click returns.
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return links.length;
}
