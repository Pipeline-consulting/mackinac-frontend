import { useEffect, useState, type MouseEvent, type ReactNode } from "react";
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp, ListTree } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useMclSectionNeighbors } from "@/hooks/useMclNavigation";
import type { MclSectionRef } from "@/lib/api";
import { cn } from "@/lib/utils";
import { isPlainClick, mclSectionLabel } from "@/utils/mclNavigation";
import { MclChapterContents } from "./MclChapterContents";

export interface MclSectionNavProps {
  /** The section being read ("18.1364"). */
  sectionNumber: string;
  /** The record being read; several records can share a section number. */
  docId?: string;
  /**
   * Shows a section in the reader, with its label ("MCL 18.1364", or
   * "Const. art. IV, § 4" in chapter 1); without it a section opens in a
   * browser tab.
   */
  onOpenSection?: (section: MclSectionRef, label: string) => void;
  /** Offer the chapter's contents. A second bar under the text shows only previous and next. */
  showChapter?: boolean;
  className?: string;
}

/**
 * Previous and next numbered section of an MCL section, and its whole chapter
 * (PIP-1562). Self-contained, so any reader can drop it in: it looks up the
 * section's place in its chapter and reports a pick through `onOpenSection`.
 * A section not in the library, or a failed lookup, shows nothing; the first
 * and last sections of a chapter say so in place of the missing step.
 */
export function MclSectionNav({
  sectionNumber,
  docId,
  onOpenSection,
  showChapter = true,
  className,
}: MclSectionNavProps) {
  const { data, isLoading } = useMclSectionNeighbors(sectionNumber, docId);
  const [chapterOpen, setChapterOpen] = useState(false);

  // A new section starts with the chapter list closed.
  useEffect(() => setChapterOpen(false), [sectionNumber, docId]);

  if (isLoading) {
    return (
      <div className={cn("flex items-center justify-between gap-2", className)} aria-busy="true">
        <Skeleton className="h-8 w-28" />
        {showChapter && <Skeleton className="h-8 w-32" />}
        <Skeleton className="h-8 w-28" />
      </div>
    );
  }
  if (!data) return null;

  const open = (event: MouseEvent, section: MclSectionRef) => {
    if (!onOpenSection || !isPlainClick(event)) return;
    event.preventDefault();
    onOpenSection(section, mclSectionLabel(section, data.chapter));
  };

  const step = (section: MclSectionRef | null, direction: "previous" | "next") => {
    const isNext = direction === "next";
    if (!section) {
      return (
        <span
          className={cn(
            "flex min-w-0 flex-1 items-center gap-1 px-2 text-xs text-muted-foreground",
            isNext && "justify-end text-right"
          )}
          aria-disabled="true"
        >
          {isNext ? "Last section in this chapter" : "First section in this chapter"}
        </span>
      );
    }
    const label = mclSectionLabel(section, data.chapter);
    return (
      <Button
        asChild
        variant="ghost"
        size="sm"
        className={cn("min-w-0 flex-1 gap-1 px-2", isNext ? "justify-end" : "justify-start")}
      >
        <a
          href={`/regulation/${section.doc_id}`}
          target="_blank"
          rel="noopener noreferrer"
          onClick={(event) => open(event, section)}
          aria-label={`${isNext ? "Next" : "Previous"} section: ${label}`}
          title={section.title ? `${label} ${section.title}` : label}
        >
          {!isNext && <ChevronLeft className="h-4 w-4 shrink-0" />}
          <span className="truncate">{label}</span>
          {isNext && <ChevronRight className="h-4 w-4 shrink-0" />}
        </a>
      </Button>
    );
  };

  return (
    <div className={className}>
      <nav
        className="flex items-center justify-between gap-1 rounded-md border border-border bg-background px-1 py-1"
        aria-label={showChapter ? "MCL section navigation" : "MCL section navigation (end of section)"}
      >
        {step(data.previous, "previous")}
        {showChapter && (
          <Button
            variant="ghost"
            size="sm"
            className="shrink-0 gap-1 px-2"
            aria-expanded={chapterOpen}
            onClick={() => setChapterOpen((value) => !value)}
            title={`Open all ${data.count} sections of chapter ${data.chapter}`}
          >
            <ListTree className="h-4 w-4 shrink-0" />
            <span>Chapter {data.chapter}</span>
            <span className="hidden text-xs text-muted-foreground sm:inline">
              {data.position} of {data.count}
            </span>
            {chapterOpen ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
          </Button>
        )}
        {step(data.next, "next")}
      </nav>
      {showChapter && chapterOpen && (
        <MclChapterContents
          className="mt-2"
          chapter={data.chapter}
          currentDocId={data.section.doc_id}
          onOpenSection={onOpenSection}
        />
      )}
    </div>
  );
}

export interface MclSectionFrameProps extends Omit<MclSectionNavProps, "showChapter" | "className" | "sectionNumber"> {
  /** The MCL section being read, or null for any other document (no bars). */
  sectionNumber: string | null;
  children: ReactNode;
  /** Classes for both bars (their width and spacing in the reader). */
  barClassName?: string;
}

/**
 * A section's text between the two bars: previous, next and the chapter above
 * it, previous and next below it, so a reader adds both with one wrapper.
 * Without a section number it shows only its children.
 */
export function MclSectionFrame({ children, barClassName, sectionNumber, ...nav }: MclSectionFrameProps) {
  if (!sectionNumber) return <>{children}</>;
  return (
    <>
      <MclSectionNav {...nav} sectionNumber={sectionNumber} className={cn("mb-3", barClassName)} />
      {children}
      <MclSectionNav {...nav} sectionNumber={sectionNumber} showChapter={false} className={cn("mt-6", barClassName)} />
    </>
  );
}
