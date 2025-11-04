import { ChevronRight } from "lucide-react";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";

interface MCLNavigationProps {
  hierarchy: any[];
  expandedChapters: Set<string>;
  expandedStatutes: Set<string>;
  onChapterToggle: (chapterId: string) => void;
  onStatuteToggle: (statuteId: string) => void;
  onLoadDocuments: (documents: any[], chapterName: string, statuteName: string) => void;
}

export function MCLNavigation({
  hierarchy,
  expandedChapters,
  expandedStatutes,
  onChapterToggle,
  onStatuteToggle,
  onLoadDocuments
}: MCLNavigationProps) {
  return (
    <div className="w-full lg:w-80 xl:w-96 lg:min-w-[280px] lg:max-w-[400px] flex-shrink-0 bg-muted/50 p-6 rounded-lg space-y-2 max-h-[calc(100vh-200px)] overflow-y-auto">
      <h3 className="font-semibold text-lg mb-4 whitespace-normal break-words">Browse by Chapter</h3>
      
      {hierarchy.map(chapter => (
        <Collapsible
          key={chapter.id}
          open={expandedChapters.has(chapter.id)}
          onOpenChange={() => onChapterToggle(chapter.id)}
        >
          <CollapsibleTrigger className="w-full flex items-center justify-between p-3 hover:bg-muted rounded transition-colors">
            <span className="font-medium text-sm text-left break-words">
              {chapter.name} ({Object.keys(chapter.statutes).length})
            </span>
            <ChevronRight className={`h-4 w-4 transition-transform flex-shrink-0 ml-2 ${
              expandedChapters.has(chapter.id) ? 'rotate-90' : ''
            }`} />
          </CollapsibleTrigger>
          
          <CollapsibleContent className="ml-4 mt-2 space-y-2">
            {Object.entries(chapter.statutes).map(([statuteName, docs]: [string, any]) => (
              <button
                key={statuteName}
                className="w-full text-left text-sm pl-3 py-2 hover:bg-muted rounded border-l-2 border-border transition-colors break-words"
                onClick={() => onLoadDocuments(docs, chapter.name, statuteName)}
                aria-label={`Load ${docs.length} documents from ${statuteName}`}
              >
                {statuteName} ({docs.length})
              </button>
            ))}
          </CollapsibleContent>
        </Collapsible>
      ))}
    </div>
  );
}
