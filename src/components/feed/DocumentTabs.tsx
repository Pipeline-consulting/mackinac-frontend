import { X } from "lucide-react";
import { cn } from "@/lib/utils";
import { DocumentTab } from "./useDocumentTabs";
import { ScrollArea, ScrollBar } from "@/components/ui/scroll-area";

interface DocumentTabsProps {
  tabs: DocumentTab[];
  activeTabId: string | null;
  onTabClick: (tabId: string) => void;
  onTabClose: (tabId: string) => void;
}

export function DocumentTabs({ tabs, activeTabId, onTabClick, onTabClose }: DocumentTabsProps) {
  if (tabs.length === 0) return null;

  return (
    <div className="border-b border-border bg-muted/30">
      <ScrollArea className="w-full">
        <div className="flex">
          {tabs.map((tab) => (
            <div
              key={tab.id}
              className={cn(
                "group flex items-center gap-2 px-4 py-2.5 border-r border-border cursor-pointer transition-colors min-w-0 max-w-[200px]",
                activeTabId === tab.id
                  ? "bg-background border-b-2 border-b-primary"
                  : "bg-muted/50 hover:bg-muted"
              )}
              onClick={() => onTabClick(tab.id)}
            >
              <span className="text-sm truncate flex-1" title={tab.title || (tab.kind === 'file' ? tab.fileName : tab.regulationId)}>
                {tab.title || (tab.kind === 'file' ? tab.fileName : tab.regulationId)}
              </span>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  onTabClose(tab.id);
                }}
                className={cn(
                  "p-0.5 rounded hover:bg-destructive/10 hover:text-destructive transition-colors shrink-0",
                  activeTabId === tab.id ? "opacity-100" : "opacity-0 group-hover:opacity-100"
                )}
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
        <ScrollBar orientation="horizontal" />
      </ScrollArea>
    </div>
  );
}
