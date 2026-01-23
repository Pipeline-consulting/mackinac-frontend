import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { ExternalLink, Calendar, User, FileText, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { format } from "date-fns";
import { ScrollArea } from "@/components/ui/scroll-area";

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
}

export function ArchiveViewerPanel({ archiveId }: ArchiveViewerPanelProps) {
  const [content, setContent] = useState<ArchiveContent | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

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
    <ScrollArea className="h-full">
      <div className="p-6 bg-background">
        {/* Header */}
        <div className="mb-6">
          <Badge variant="secondary" className="text-xs mb-3">
            📦 Archived Content
          </Badge>

          <h1 className="text-xl font-bold mb-3">{content.title}</h1>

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
            <div className="flex flex-col gap-2">
              <p className="text-muted-foreground">
                <span className="font-medium text-foreground">Archived:</span>{" "}
                {format(new Date(content.archivedAt), "MMM d, yyyy 'at' h:mm a")}
              </p>
              <div className="flex items-center justify-between gap-2">
                <p className="text-muted-foreground truncate flex-1 text-xs">
                  {content.originalUrl}
                </p>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => window.open(content.originalUrl, '_blank')}
                  className="shrink-0 h-7 text-xs"
                >
                  <ExternalLink className="h-3 w-3 mr-1" />
                  Original
                </Button>
              </div>
            </div>
          </div>
        </div>

        {/* Content */}
        <div className="prose prose-sm prose-neutral dark:prose-invert max-w-none">
          {content.textContent.split('\n').map((paragraph, index) => {
            const trimmed = paragraph.trim();
            if (!trimmed) return null;
            
            // Handle markdown headers
            if (trimmed.startsWith('# ')) {
              return <h1 key={index} className="text-xl font-bold mt-6 mb-3">{trimmed.slice(2)}</h1>;
            }
            if (trimmed.startsWith('## ')) {
              return <h2 key={index} className="text-lg font-semibold mt-5 mb-2">{trimmed.slice(3)}</h2>;
            }
            if (trimmed.startsWith('### ')) {
              return <h3 key={index} className="text-base font-medium mt-4 mb-2">{trimmed.slice(4)}</h3>;
            }
            
            // Handle list items
            if (trimmed.startsWith('- ') || trimmed.startsWith('* ')) {
              return (
                <li key={index} className="ml-4 text-foreground/90 text-sm">
                  {trimmed.slice(2)}
                </li>
              );
            }
            
            // Regular paragraphs
            return (
              <p key={index} className="mb-3 text-foreground/90 leading-relaxed text-sm">
                {trimmed}
              </p>
            );
          })}
        </div>
      </div>
    </ScrollArea>
  );
}
