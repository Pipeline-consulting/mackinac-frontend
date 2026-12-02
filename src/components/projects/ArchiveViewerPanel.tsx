import { useState, useEffect, useCallback, useRef } from "react";
import { supabase } from "@/integrations/supabase/client";
import { ExternalLink, Calendar, User, FileText, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { format } from "date-fns";
import { ScrollArea } from "@/components/ui/scroll-area";
import { DocumentSearch } from "@/components/DocumentSearch";
import { TextSelectionTooltip } from "@/components/highlights/TextSelectionTooltip";
import { HighlightDrawer } from "@/components/highlights/HighlightDrawer";
import { HighlightedContent } from "@/components/highlights/HighlightedContent";
import { DocumentLinkWrapper } from "@/components/DocumentLinkWrapper";
import { ZoomControls } from "@/components/ZoomControls";
import { useLinkActionsProject } from "@/contexts/LinkActionsContext";
import { highlightSearchTerm, scrollToMatch } from "@/utils/textHighlighter";
import { useDocumentTextSearch } from "@/hooks/useDocumentTextSearch";
import { useInDocumentSearchShortcut } from "@/hooks/useInDocumentSearchShortcut";
import { withoutTrailingPunctuation } from "@/utils/linkActions";

const URL_REGEX = /https?:\/\/[^\s<>"'()[\]{}]+/g;

/**
 * `inProject`: the page is a project's saved resource, so a click on a link
 * reaches DocumentLinkWrapper, which offers "Open in new tab" and "Save to
 * project" (PIP-522). Elsewhere the link opens a new tab at once.
 */
function linkifyText(text: string, searchQuery?: string, inProject = false): React.ReactNode {
  const parts: React.ReactNode[] = [];
  let last = 0;
  let match: RegExpExecArray | null;
  URL_REGEX.lastIndex = 0;

  const renderText = (s: string) => searchQuery ? highlightSearchTerm(s, searchQuery) : s;

  while ((match = URL_REGEX.exec(text)) !== null) {
    if (match.index > last) parts.push(renderText(text.slice(last, match.index)));
    // The punctuation that ends the sentence stays text, outside the link.
    const url = withoutTrailingPunctuation(match[0]);
    let display = url;
    try {
      const { host, pathname } = new URL(url);
      const path = pathname.length > 20 ? pathname.slice(0, 18) + "…" : pathname;
      display = host + (path === "/" ? "" : path);
    } catch { /* malformed url */ }
    parts.push(
      <a
        key={match.index}
        href={url}
        // The shortened text is no title for a saved link: the address is.
        title={url}
        target="_blank"
        rel="noreferrer"
        className="text-primary underline break-all"
        onClick={inProject ? undefined : (e) => e.stopPropagation()}
      >
        {display}
      </a>
    );
    last = match.index + url.length;
  }

  if (last < text.length) parts.push(renderText(text.slice(last)));
  return parts.length === 1 && typeof parts[0] === "string" ? parts[0] : parts;
}

interface ArchiveContent {
  originalUrl: string;
  archivedAt: string;
  title: string;
  textContent: string;
  metadata: {
    author?: string;
    publishedDate?: string;
    wordCount: number;
    description?: string;
  };
}

interface ArchiveViewerPanelProps {
  archiveId: string;
  defaultProjectId?: string;
}

export function ArchiveViewerPanel({ archiveId, defaultProjectId }: ArchiveViewerPanelProps) {
  const [content, setContent] = useState<ArchiveContent | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const {
    searchQuery,
    matchCount,
    currentMatchIndex,
    setSearchQuery,
    setMatchCount,
    clear: clearSearch,
    next: nextMatch,
    previous: previousMatch,
  } = useDocumentTextSearch();

  const searchInputRef = useRef<HTMLInputElement>(null);
  const viewerContainerRef = useRef<HTMLDivElement>(null);

  useInDocumentSearchShortcut(viewerContainerRef, searchInputRef);
  
  const [zoom, setZoom] = useState(1.0);

  // Highlighting state
  const [selectedText, setSelectedText] = useState("");
  const [textToHighlight, setTextToHighlight] = useState("");
  const [selectionPosition, setSelectionPosition] = useState<{ x: number; y: number; yBottom?: number } | null>(null);
  const [isHighlightDrawerOpen, setIsHighlightDrawerOpen] = useState(false);
  const [editingHighlightId, setEditingHighlightId] = useState<string | null>(null);
  
  const contentRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    async function loadArchive() {
      if (!archiveId) {
        setError("No archive ID provided");
        setIsLoading(false);
        return;
      }

      try {
        // Fetch archive record from database
        const { data: archiveRecord, error: dbError } = await supabase
          .from('url_archives')
          .select('*')
          .eq('id', archiveId)
          .single();

        if (dbError || !archiveRecord) {
          console.error('Database error:', dbError);
          setError("Archive not found");
          setIsLoading(false);
          return;
        }

        // Fetch content from storage
        const { data: fileData, error: storageError } = await supabase.storage
          .from('archives')
          .download(archiveRecord.storage_path);

        if (storageError || !fileData) {
          console.error('Storage error:', storageError);
          setError("Failed to load archive content");
          setIsLoading(false);
          return;
        }

        const contentText = await fileData.text();
        const parsedContent = JSON.parse(contentText) as ArchiveContent;
        setContent(parsedContent);

      } catch (err) {
        console.error('Load error:', err);
        setError("Failed to load archive");
      } finally {
        setIsLoading(false);
      }
    }

    loadArchive();
  }, [archiveId]);

  // Count search matches when content or search changes
  useEffect(() => {
    if (!content?.textContent || !searchQuery) {
      setMatchCount(0);
      return;
    }
    
    const regex = new RegExp(searchQuery.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
    const matches = content.textContent.match(regex);
    setMatchCount(matches?.length || 0);
  }, [content?.textContent, searchQuery]);

  useEffect(() => {
    if (searchQuery && currentMatchIndex >= 0) {
      const timer = setTimeout(() => scrollToMatch(currentMatchIndex), 50);
      return () => clearTimeout(timer);
    }
  }, [currentMatchIndex, searchQuery]);

  // Text selection handler
  const handleTextSelection = useCallback(() => {
    if (isHighlightDrawerOpen) return;
    
    const selection = window.getSelection();
    const text = selection?.toString().trim();
    
    if (text && text.length > 0) {
      const range = selection?.getRangeAt(0);
      const rect = range?.getBoundingClientRect();
      
      if (rect) {
        setSelectedText(text);
        setSelectionPosition({
          x: rect.left + rect.width / 2,
          y: rect.top,
          yBottom: rect.bottom,
        });
      }
    } else {
      setSelectedText("");
      setSelectionPosition(null);
    }
  }, [isHighlightDrawerOpen]);

  // Click outside handler
  const handleClickOutside = useCallback((e: MouseEvent) => {
    const target = e.target as HTMLElement;
    if (target.closest('[data-selection-tooltip]')) return;
    
    setSelectedText("");
    setSelectionPosition(null);
  }, []);

  useEffect(() => {
    document.addEventListener('mouseup', handleTextSelection);
    document.addEventListener('mousedown', handleClickOutside);
    
    return () => {
      document.removeEventListener('mouseup', handleTextSelection);
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [handleTextSelection, handleClickOutside]);

  const handleHighlightClick = (highlightId: string) => {
    setEditingHighlightId(highlightId);
    setIsHighlightDrawerOpen(true);
  };

  const handleOpenHighlightDrawer = () => {
    setTextToHighlight(selectedText);
    setSelectedText("");
    setSelectionPosition(null);
    window.getSelection()?.removeAllRanges();
    setIsHighlightDrawerOpen(true);
  };

  const handleDismissTooltip = () => {
    setSelectedText("");
    setSelectionPosition(null);
    window.getSelection()?.removeAllRanges();
  };

  const inProject = useLinkActionsProject() !== null;
  const renderInline = (text: string) => linkifyText(text, searchQuery || undefined, inProject);

  const renderParagraph = (text: string, key: number) => {
    const trimmed = text.trim();
    if (!trimmed) return null;

    if (trimmed.startsWith("# "))
      return <h1 key={key} className="text-xl font-bold mt-6 mb-3">{renderInline(trimmed.slice(2))}</h1>;
    if (trimmed.startsWith("## "))
      return <h2 key={key} className="text-lg font-semibold mt-5 mb-2">{renderInline(trimmed.slice(3))}</h2>;
    if (trimmed.startsWith("### "))
      return <h3 key={key} className="text-base font-medium mt-4 mb-2">{renderInline(trimmed.slice(4))}</h3>;
    if (trimmed.startsWith("- ") || trimmed.startsWith("* "))
      return <li key={key} className="ml-4 text-foreground/90 text-sm">{renderInline(trimmed.slice(2))}</li>;

    return (
      <p key={key} className="mb-3 text-foreground/90 leading-relaxed text-sm">
        {renderInline(trimmed)}
      </p>
    );
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="flex flex-col items-center gap-4">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
          <p className="text-muted-foreground text-sm">Loading archive...</p>
        </div>
      </div>
    );
  }

  if (error || !content) {
    return (
      <div className="flex flex-col items-center justify-center h-full gap-3 p-6">
        <FileText className="h-12 w-12 text-muted-foreground/50" />
        <p className="text-muted-foreground text-sm">
          {error || "Archive not found"}
        </p>
      </div>
    );
  }

  return (
    <div ref={viewerContainerRef} tabIndex={-1} className="flex flex-col h-full outline-none">
      {/* Search + Zoom bar */}
      <div className="px-3 pt-2 pb-1 bg-background flex items-center gap-2 shrink-0 border-b border-border">
        <div className="flex-1">
          <DocumentSearch
            inputRef={searchInputRef}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            matchCount={matchCount}
            currentMatch={currentMatchIndex}
            onPrevious={previousMatch}
            onNext={nextMatch}
            onClear={clearSearch}
          />
        </div>
        <ZoomControls
          zoom={zoom}
          onZoomIn={() => setZoom(z => Math.min(+(z + 0.25).toFixed(2), 2.0))}
          onZoomOut={() => setZoom(z => Math.max(+(z - 0.25).toFixed(2), 0.5))}
          onReset={() => setZoom(1.0)}
        />
      </div>

      <ScrollArea className="flex-1">
        <DocumentLinkWrapper>
        <div ref={contentRef} className="px-4 py-3 bg-background" style={{ zoom }}>
          {/* Header */}
          <div className="mb-6">
            <Badge variant="secondary" className="text-xs mb-3">
              📦 Archived Content
            </Badge>

            <h1 className="text-xl font-bold mb-3">
              {searchQuery ? highlightSearchTerm(content.title, searchQuery) : content.title}
            </h1>

            {/* Metadata bar */}
            <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground mb-4">
              {content.metadata.author && (
                <div className="flex items-center gap-1">
                  <User className="h-3.5 w-3.5" />
                  <span>{content.metadata.author}</span>
                </div>
              )}
              {content.metadata.publishedDate && (
                <div className="flex items-center gap-1">
                  <Calendar className="h-3.5 w-3.5" />
                  <span>{content.metadata.publishedDate}</span>
                </div>
              )}
              <div className="flex items-center gap-1">
                <FileText className="h-3.5 w-3.5" />
                <span>{content.metadata.wordCount.toLocaleString()} words</span>
              </div>
            </div>

            {/* Archive info box */}
            <div className="bg-muted/50 border rounded-lg p-3 text-sm">
              <p className="text-muted-foreground">
                <span className="font-medium text-foreground">Archived:</span>{" "}
                {format(new Date(content.archivedAt), "MMM d, yyyy 'at' h:mm a")}
              </p>
              <p className="text-muted-foreground truncate text-xs mt-1">
                {content.originalUrl}
              </p>
            </div>
          </div>

          {/* Content with highlight support */}
          <HighlightedContent 
            documentId={archiveId}
            onHighlightClick={handleHighlightClick}
          >
            <div className="prose prose-sm prose-neutral dark:prose-invert max-w-none">
              {content.textContent.split('\n').map((paragraph, index) => 
                renderParagraph(paragraph, index)
              )}
            </div>
          </HighlightedContent>
        </div>
        </DocumentLinkWrapper>
      </ScrollArea>

      {/* Footer */}
      <div className="shrink-0 border-t border-border px-4 py-3 flex items-center justify-end">
        <Button
          variant="ghost"
          size="sm"
          onClick={() => window.open(content.originalUrl, '_blank')}
          className="h-8 text-xs text-muted-foreground"
        >
          <ExternalLink className="h-3.5 w-3.5 mr-1" />
          Open Source
        </Button>
      </div>

      {/* Text Selection Tooltip */}
      {selectedText && selectionPosition && (
        <div data-selection-tooltip>
          <TextSelectionTooltip
            selectedText={selectedText}
            position={selectionPosition}
            onHighlight={handleOpenHighlightDrawer}
            onDismiss={handleDismissTooltip}
          />
        </div>
      )}

      {/* Highlight Drawer */}
      <HighlightDrawer
        open={isHighlightDrawerOpen}
        onOpenChange={(open) => {
          setIsHighlightDrawerOpen(open);
          if (!open) {
            setTextToHighlight("");
            setEditingHighlightId(null);
          }
        }}
        selectedText={textToHighlight}
        documentId={archiveId}
        editingHighlightId={editingHighlightId}
        defaultProjectId={defaultProjectId}
        hideProjectSelector={!!defaultProjectId}
      />
    </div>
  );
}
