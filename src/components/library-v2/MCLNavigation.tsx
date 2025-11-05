import { useMemo } from "react";
import { Combobox } from "@/components/ui/combobox";

interface MCLNavigationProps {
  hierarchy: any[];
  selectedChapter: string;
  selectedStatute: string;
  onChapterChange: (chapterId: string) => void;
  onStatuteChange: (statuteName: string) => void;
}

export function MCLNavigation({
  hierarchy,
  selectedChapter,
  selectedStatute,
  onChapterChange,
  onStatuteChange
}: MCLNavigationProps) {
  // Transform hierarchy into chapter options
  const chapterOptions = useMemo(() => {
    return hierarchy.map(chapter => ({
      value: chapter.id,
      label: chapter.description 
        ? `Chapter ${chapter.id} - ${chapter.description}`
        : `Chapter ${chapter.id}`,
      count: Object.keys(chapter.statutes).length
    }));
  }, [hierarchy]);

  // Get statute options based on selected chapter
  const statuteOptions = useMemo(() => {
    if (!selectedChapter) return [];
    
    const chapter = hierarchy.find(c => c.id === selectedChapter);
    if (!chapter) return [];

    return Object.entries(chapter.statutes).map(([statuteName, docs]: [string, any]) => ({
      value: statuteName,
      label: statuteName,
      count: docs.length
    }));
  }, [hierarchy, selectedChapter]);

  const selectedChapterData = hierarchy.find(c => c.id === selectedChapter);
  const documentCount = selectedChapterData && selectedStatute
    ? selectedChapterData.statutes[selectedStatute]?.length || 0
    : 0;

  return (
    <div className="w-full lg:w-80 xl:w-96 lg:min-w-[280px] lg:max-w-[400px] flex-shrink-0 bg-muted/50 p-6 rounded-lg space-y-4 max-h-[calc(100vh-200px)] overflow-y-auto">
      <h3 className="font-semibold text-lg mb-2 whitespace-normal break-words">Browse by Structure</h3>
      
      <div className="space-y-4">
        <div className="space-y-2">
          <label className="text-sm font-medium text-foreground">Chapter</label>
          <Combobox
            value={selectedChapter}
            onValueChange={onChapterChange}
            options={chapterOptions}
            placeholder="Select Chapter..."
            emptyMessage="No chapters found"
          />
        </div>

        {selectedChapter && (
          <div className="space-y-2">
            <label className="text-sm font-medium text-foreground">Section</label>
            <Combobox
              value={selectedStatute}
              onValueChange={onStatuteChange}
              options={statuteOptions}
              placeholder="Select Section..."
              emptyMessage="No sections found"
            />
          </div>
        )}

        {selectedChapter && selectedStatute && (
          <div className="text-sm text-muted-foreground pt-2 border-t">
            {documentCount} {documentCount === 1 ? 'document' : 'documents'} available
          </div>
        )}
      </div>
    </div>
  );
}
