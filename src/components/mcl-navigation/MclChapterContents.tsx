import { useDeferredValue, useEffect, useMemo, useRef, useState, type MouseEvent } from "react";
import { Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useMclChapter } from "@/hooks/useMclNavigation";
import type { MclSectionRef } from "@/lib/api";
import { cn } from "@/lib/utils";
import { NonCurrentBadge } from "@/components/NonCurrentMarker";
import { MCL_SOURCE, nonCurrentOf } from "@/utils/nonCurrent";
import {
  isPlainClick,
  mclChapterGroups,
  mclChapterHeading,
  mclSectionLabel,
  mclSectionNumber,
} from "@/utils/mclNavigation";

export interface MclChapterContentsProps {
  chapter: string;
  /** The record being read, marked in the list and scrolled into view. */
  currentDocId?: string;
  /** Opens a section in the reader, with its label; without it a section opens in a browser tab. */
  onOpenSection?: (section: MclSectionRef, label: string) => void;
  className?: string;
}

/**
 * Every section of an MCL chapter, grouped by Act, in number order (PIP-1562).
 * Self-contained so any reader can show it: it reads the chapter itself and
 * reports a pick through `onOpenSection`.
 */
export function MclChapterContents({ chapter, currentDocId, onOpenSection, className }: MclChapterContentsProps) {
  const { data, isLoading, isError, refetch, isFetching } = useMclChapter(chapter);
  const [filter, setFilter] = useState("");
  const listRef = useRef<HTMLDivElement>(null);

  // A large chapter (324 has over 3,000 sections) is filtered behind the
  // typing, so the box stays responsive while the list catches up.
  const shownFilter = useDeferredValue(filter);
  const groups = useMemo(() => (data ? mclChapterGroups(data, shownFilter) : []), [data, shownFilter]);

  // Bring the section being read into view inside the list, without moving the page.
  useEffect(() => {
    const list = listRef.current;
    const current = list?.querySelector<HTMLElement>('[aria-current="true"]');
    if (!list || !current) return;
    // The list is positioned, so the row's offsetTop is measured from it.
    list.scrollTop = current.offsetTop - list.clientHeight / 2 + current.clientHeight / 2;
  }, [data, currentDocId]);

  const open = (event: MouseEvent, section: MclSectionRef) => {
    if (!onOpenSection || !isPlainClick(event)) return;
    event.preventDefault();
    onOpenSection(section, mclSectionLabel(section, chapter));
  };

  if (isLoading) {
    return (
      <div className={cn("space-y-2 rounded-md border border-border p-3", className)} aria-busy="true">
        <Skeleton className="h-4 w-1/2" />
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-5/6" />
        <Skeleton className="h-4 w-4/6" />
      </div>
    );
  }

  if (isError || data === null || data === undefined) {
    return (
      <div className={cn("rounded-md border border-border p-3 text-sm text-muted-foreground", className)} role="status">
        {data === null ? (
          <p>Chapter {chapter} is not in the library.</p>
        ) : (
          <div className="flex items-center justify-between gap-2">
            <p>Couldn't load chapter {chapter}.</p>
            <Button variant="outline" size="sm" onClick={() => refetch()} disabled={isFetching}>
              Try again
            </Button>
          </div>
        )}
      </div>
    );
  }

  return (
    <section
      className={cn("rounded-md border border-border", className)}
      aria-label={`Contents of MCL chapter ${data.chapter}`}
    >
      <header className="space-y-2 border-b border-border p-3">
        <div className="flex items-baseline justify-between gap-2">
          <h3 className="text-sm font-semibold">{mclChapterHeading(data.chapter, data.description)}</h3>
          <span className="shrink-0 text-xs text-muted-foreground">
            {data.count} {data.count === 1 ? "section" : "sections"}
          </span>
        </div>
        <div className="relative">
          <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={filter}
            onChange={(event) => setFilter(event.target.value)}
            placeholder="Filter by number or title"
            aria-label={`Filter the sections of chapter ${data.chapter}`}
            className="h-8 pl-7 text-sm"
          />
        </div>
      </header>
      <div ref={listRef} className="relative max-h-[50vh] overflow-y-auto py-1">
        {groups.length === 0 ? (
          <p className="px-3 py-2 text-sm text-muted-foreground">No sections match "{shownFilter.trim()}".</p>
        ) : (
          groups.map((group, index) => (
            <div key={`${group.act ?? ""}-${index}`}>
              {group.act && (
                <p className="sticky top-0 z-10 bg-background px-3 pb-1 pt-2 text-xs font-medium text-muted-foreground">
                  {group.act}
                  {group.description ? ` · ${group.description}` : ""}
                </p>
              )}
              <ul>
                {group.sections.map((section) => {
                  const isCurrent = section.doc_id === currentDocId;
                  return (
                    <li key={section.doc_id}>
                      <a
                        href={`/regulation/${section.doc_id}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(event) => open(event, section)}
                        aria-current={isCurrent ? "true" : undefined}
                        title={
                          section.title
                            ? `${mclSectionLabel(section, data.chapter)} ${section.title}`
                            : mclSectionLabel(section, data.chapter)
                        }
                        className={cn(
                          "flex gap-2 px-3 py-1 text-sm hover:bg-muted",
                          isCurrent ? "bg-muted font-medium text-foreground" : "text-foreground/90"
                        )}
                      >
                        <span className="shrink-0 tabular-nums text-primary">{mclSectionNumber(section)}</span>
                        <span className="min-w-0 truncate">{section.title}</span>
                        <NonCurrentBadge
                          className="ml-auto self-center"
                          marker={nonCurrentOf({ source: MCL_SOURCE, title: section.title })}
                        />
                      </a>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))
        )}
      </div>
    </section>
  );
}
