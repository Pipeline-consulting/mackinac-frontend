import { useMemo } from "react";
import { Combobox } from "@/components/ui/combobox";
import { Button } from "@/components/ui/button";
import { Bookmark, Loader2 } from "lucide-react";
import { DropdownChapter, DropdownStatute, DropdownSection } from "@/lib/api";

interface MCLNavigationProps {
  chapters: DropdownChapter[];
  statutes: DropdownStatute[];
  sections: DropdownSection[];
  selectedChapter: string;
  selectedStatute: string;
  selectedSection: string;
  onChapterChange: (chapterId: string) => void;
  onStatuteChange: (statute: string) => void;
  onSectionChange: (section: string) => void;
  isLoading?: boolean;
  documentCount?: number;
  searchSlot?: React.ReactNode;
  compact?: boolean;
  onSaveChapter?: () => void;
  onSaveStatute?: () => void;
}

export function MCLNavigation({
  chapters,
  statutes,
  sections,
  selectedChapter,
  selectedStatute,
  selectedSection,
  onChapterChange,
  onStatuteChange,
  onSectionChange,
  isLoading = false,
  documentCount = 0,
  searchSlot,
  compact = false,
  onSaveChapter,
  onSaveStatute,
}: MCLNavigationProps) {
  // Transform chapters into options
  const chapterOptions = useMemo(() => {
    return chapters.map(chapter => ({
      value: chapter.chapter,
      label: chapter.description || `Chapter ${chapter.chapter}`,
      count: chapter.count
    }));
  }, [chapters]);

  // Transform statutes into options
  const statuteOptions = useMemo(() => {
    return statutes.map(statute => ({
      value: statute.statute,
      label: statute.description 
        ? `${statute.statute}: ${statute.description}`
        : statute.statute,
      count: statute.count
    }));
  }, [statutes]);

  // Transform sections into options
  const sectionOptions = useMemo(() => {
    return sections.map(section => ({
      value: section.section_number,
      label: section.title || section.section_number
    }));
  }, [sections]);

  return (
    <div className={compact ? "flex min-w-0 flex-wrap items-end gap-3" : "w-full space-y-4 rounded-lg bg-muted/50 p-6"}>
      {!compact && <h3 className="mb-3 whitespace-normal break-words text-lg font-semibold">Browse by Structure</h3>}
      {searchSlot && <div className="mb-3">{searchSlot}</div>}
      
      {isLoading && chapters.length === 0 ? (
        <div className="flex items-center justify-center py-8">
          <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
          <p className="ml-3 text-sm text-muted-foreground">Loading chapters...</p>
        </div>
      ) : (
        <div className={compact ? "contents" : "space-y-4"}>
          <div className={compact ? "flex min-w-[220px] flex-1 flex-col items-stretch gap-1" : "space-y-2"}>
            <label className={compact ? "text-xs font-medium text-muted-foreground" : "text-sm font-medium text-foreground"}>Chapter</label>
            <Combobox
              value={selectedChapter}
              onValueChange={onChapterChange}
              options={chapterOptions}
              placeholder="Select Chapter..."
              emptyMessage="No chapters found"
              className={compact ? "h-10 w-full rounded-[10px] bg-card" : undefined}
            />
            {selectedChapter && !selectedStatute && onSaveChapter && (
              <Button
                variant="outline"
                size="sm"
                className={compact ? "h-9 w-full justify-start rounded-[10px]" : "w-full justify-start"}
                onClick={onSaveChapter}
              >
                <Bookmark className="h-4 w-4" />
                Save chapter to project
              </Button>
            )}
          </div>

          {selectedChapter && (
            <div className={compact ? "flex min-w-[220px] flex-1 flex-col items-stretch gap-1" : "space-y-2"}>
              <label className={compact ? "text-xs font-medium text-muted-foreground" : "text-sm font-medium text-foreground"}>Statute</label>
              <Combobox
                value={selectedStatute}
                onValueChange={onStatuteChange}
                options={statuteOptions}
                placeholder="Select Statute..."
                emptyMessage={isLoading ? "Loading statutes..." : "No statutes found"}
                disabled={isLoading}
                className={compact ? "h-10 w-full rounded-[10px] bg-card" : undefined}
              />
              {selectedStatute && onSaveStatute && (
                <Button
                  variant="outline"
                  size="sm"
                  className={compact ? "h-9 w-full justify-start rounded-[10px]" : "w-full justify-start"}
                  onClick={onSaveStatute}
                >
                  <Bookmark className="h-4 w-4" />
                  Save Public Act to project
                </Button>
              )}
            </div>
          )}

          {selectedChapter && selectedStatute && sections.length > 0 && (
            <div className={compact ? "flex min-w-[210px] flex-1 items-center gap-2" : "space-y-2"}>
              <label className={compact ? "shrink-0 text-sm font-medium text-foreground" : "text-sm font-medium text-foreground"}>Section</label>
              <Combobox
                value={selectedSection}
                onValueChange={onSectionChange}
                options={sectionOptions}
                placeholder="Select Section (optional)..."
                emptyMessage={isLoading ? "Loading sections..." : "No sections found"}
                disabled={isLoading}
                className={compact ? "h-10 rounded-[10px] bg-card" : undefined}
              />
            </div>
          )}

          {!compact && selectedChapter && documentCount > 0 && (
            <div className="text-sm text-muted-foreground pt-2 border-t">
              {documentCount} {documentCount === 1 ? 'document' : 'documents'} available
            </div>
          )}
        </div>
      )}
    </div>
  );
}
