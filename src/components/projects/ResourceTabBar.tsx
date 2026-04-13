import { X, LayoutGrid, FileText, Scale, Link2, Camera, Highlighter, File } from "lucide-react";
import { useState, useRef } from "react";
import { cn } from "@/lib/utils";
import type { ResourceTab, ResourceTabType } from "@/types/resourceTab";

function TabIcon({ type }: { type: ResourceTabType }) {
  const base = "h-3.5 w-3.5 shrink-0";
  switch (type) {
    case "document": return <FileText className={`${base} text-blue-400`} />;
    case "linkedDoc": return <Scale className={`${base} text-violet-400`} />;
    case "archive": return <Link2 className={`${base} text-cyan-400`} />;
    case "screenshot": return <Camera className={`${base} text-pink-400`} />;
    case "note": return <FileText className={`${base} text-amber-400`} />;
    case "highlight": return <Highlighter className={`${base} text-emerald-500`} />;
    case "pdf": return <File className={`${base} text-orange-400`} />;
  }
}

interface ResourceTabBarProps {
  tabs: ResourceTab[];
  activeTabId: string | null;
  onTabClick: (tabId: string) => void;
  onTabClose: (tabId: string) => void;
  onReorder: (fromId: string, toId: string) => void;
  onShowAllResources: () => void;
}

export function ResourceTabBar({
  tabs,
  activeTabId,
  onTabClick,
  onTabClose,
  onReorder,
  onShowAllResources,
}: ResourceTabBarProps) {
  const isShowingResources = activeTabId === null;
  const [dragOverId, setDragOverId] = useState<string | null>(null);
  const dragIdRef = useRef<string | null>(null);

  return (
    <div className="shrink-0 border-b border-border bg-muted/30 flex items-stretch h-[40px] overflow-hidden">
      <button
        className={cn(
          "flex items-center gap-1.5 px-3 text-xs font-medium border-r border-border transition-colors shrink-0",
          isShowingResources
            ? "bg-background text-foreground shadow-[inset_0_-1px_0_hsl(var(--primary))]"
            : "text-muted-foreground hover:text-foreground hover:bg-muted/50"
        )}
        onClick={onShowAllResources}
      >
        <LayoutGrid className="h-3.5 w-3.5" />
        Resources
      </button>

      {tabs.length > 0 && (
        <div className="flex flex-1 min-w-0 overflow-hidden">
          {tabs.map((tab) => (
              <div
                key={tab.id}
                draggable
                onDragStart={(e) => {
                  dragIdRef.current = tab.id;
                  e.dataTransfer.effectAllowed = "move";
                }}
                onDragOver={(e) => {
                  e.preventDefault();
                  e.dataTransfer.dropEffect = "move";
                  setDragOverId(tab.id);
                }}
                onDragLeave={() => setDragOverId(null)}
                onDrop={(e) => {
                  e.preventDefault();
                  if (dragIdRef.current) onReorder(dragIdRef.current, tab.id);
                  dragIdRef.current = null;
                  setDragOverId(null);
                }}
                onDragEnd={() => { dragIdRef.current = null; setDragOverId(null); }}
                className={cn(
                  "group relative flex items-center gap-1.5 px-3 border-r border-border cursor-grab active:cursor-grabbing transition-colors flex-1 min-w-0 overflow-hidden",
                  activeTabId === tab.id
                    ? "bg-background shadow-[inset_0_-1px_0_hsl(var(--primary))]"
                    : "hover:bg-muted/50",
                  dragOverId === tab.id && dragIdRef.current !== tab.id && "border-l-2 border-l-primary"
                )}
                onClick={() => onTabClick(tab.id)}
              >
                <TabIcon type={tab.type} />
                <span className="text-xs truncate flex-1 min-w-0" title={tab.title}>
                  {tab.title}
                </span>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    onTabClose(tab.id);
                  }}
                  className="absolute right-0 inset-y-0 flex items-center pl-3 pr-1.5 opacity-0 group-hover:opacity-100 transition-opacity hover:text-destructive"
                  style={{
                    background: activeTabId === tab.id
                      ? "linear-gradient(to right, transparent, hsl(var(--background)) 40%)"
                      : "linear-gradient(to right, transparent, hsl(var(--muted)) 40%)",
                  }}
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            ))}
        </div>
      )}
    </div>
  );
}
