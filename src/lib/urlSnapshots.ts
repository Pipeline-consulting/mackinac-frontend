/**
 * Saved snapshots of external pages for the resource panel (PIP-965): reading
 * a snapshot's manifest, finding the user's earlier snapshot of a URL, and
 * taking a new one once per user and page.
 */
import { supabase } from "@/integrations/supabase/client";
import { sameUrlVariants } from "@/utils/resourceUrl";

export interface Snapshot {
  archiveId: string;
  archivedAt: string | null;
  pdfPath: string | null;
  htmlPath: string | null;
  text: string | null;
}

/**
 * A saved snapshot's viewable parts, read from its JSON manifest in Storage.
 * Null when it holds nothing to show (no HTML, PDF or text), so it is treated
 * as no snapshot at all.
 */
export async function readSnapshot(
  archiveId: string,
  archivedAt: string | null,
  storagePath?: string | null
): Promise<Snapshot | null> {
  let path = storagePath ?? null;
  if (!path) {
    const { data: record, error: recordError } = await supabase
      .from("url_archives")
      .select("storage_path")
      .eq("id", archiveId)
      .single();
    if (recordError || !record?.storage_path) {
      throw new Error(recordError?.message || "Archive metadata missing.");
    }
    path = record.storage_path as string;
  }
  const { data: file, error: fileError } = await supabase.storage.from("archives").download(path);
  if (fileError || !file) {
    throw new Error(fileError?.message || "Could not download archive.");
  }
  const parsed = JSON.parse(await file.text());
  const present = (value: unknown) => (typeof value === "string" && value.trim() ? value : null);
  const pdfPath = present(parsed.pdfStoragePath);
  const htmlPath = present(parsed.htmlStoragePath);
  const text = present(parsed.textContent);
  if (!pdfPath && !htmlPath && !text) return null;
  return { archiveId, archivedAt, pdfPath, htmlPath, text };
}

/**
 * Earlier snapshots read before giving up, newest first. Few, because they are
 * read one after another before the panel shows anything.
 */
const EARLIER_SNAPSHOTS_TRIED = 3;

/**
 * Snapshots that failed to display in this tab. The lookup skips them, so a
 * broken one does not come back on every open while an older one works.
 */
const failedSnapshots = new Set<string>();

/** Skip this snapshot from now on in this tab: it failed to display. */
export function markSnapshotFailed(archiveId: string): void {
  failedSnapshots.add(archiveId);
}

/** Offer these snapshots again: the user asked to retry showing them. */
export function clearSnapshotsFailed(archiveIds: Iterable<string>): void {
  for (const id of archiveIds) failedSnapshots.delete(id);
}

/**
 * The user's newest snapshot of this URL (any trailing-slash spelling) that
 * has something to show. A newer one that is empty, unreadable or failed to
 * display falls back to the one before it. Read one at a time: a manifest
 * holds the page's text, and the newest is almost always the one shown.
 */
export async function findEarlierSnapshot(userId: string, url: string): Promise<Snapshot | null> {
  const { data, error } = await supabase
    .from("url_archives")
    .select("id, archived_at, storage_path")
    .eq("user_id", userId)
    .in("original_url", sameUrlVariants(url))
    .order("archived_at", { ascending: false })
    .limit(EARLIER_SNAPSHOTS_TRIED + failedSnapshots.size);
  if (error) throw new Error(error.message);
  const rows = (data ?? []).filter((row) => !failedSnapshots.has(row.id as string));
  for (const row of rows.slice(0, EARLIER_SNAPSHOTS_TRIED)) {
    try {
      const found = await readSnapshot(
        row.id as string,
        (row.archived_at as string | null) ?? null,
        row.storage_path as string | null
      );
      if (found) return found;
    } catch (err) {
      console.warn("Skipping an earlier snapshot that could not be read", err);
    }
  }
  return null;
}

/**
 * Captures still running, by user and URL. Closing the panel does not stop one
 * on the server, so reopening the URL waits for it instead of starting a
 * second; another user signing in on the tab never joins it.
 */
const pendingCaptures = new Map<string, Promise<Snapshot | null>>();

const captureKey = (userId: string | null, url: string) => `${userId ?? ""} ${url}`;

/** A capture running for this user and page, under any trailing-slash spelling of its URL. */
export function pendingCaptureFor(userId: string | null, url: string): Promise<Snapshot | null> | undefined {
  for (const variant of sameUrlVariants(url)) {
    const pending = pendingCaptures.get(captureKey(userId, variant));
    if (pending) return pending;
  }
  return undefined;
}

export function captureOnce(userId: string | null, url: string, title: string): Promise<Snapshot | null> {
  const pending = pendingCaptureFor(userId, url);
  if (pending) return pending;
  const key = captureKey(userId, url);
  const capture = (async () => {
    const { data, error } = await supabase.functions.invoke("archive-url", {
      body: { url, title: title || undefined },
    });
    if (error || !data?.archiveId) {
      throw new Error(error?.message || "Could not create a preview snapshot for this URL.");
    }
    const takenAt = typeof data.archivedAt === "string" ? data.archivedAt : new Date().toISOString();
    return readSnapshot(data.archiveId as string, takenAt);
  })().finally(() => pendingCaptures.delete(key));
  pendingCaptures.set(key, capture);
  return capture;
}
