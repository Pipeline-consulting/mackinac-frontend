import { useState, useEffect } from "react";
import { useParams, Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { ArrowLeft, ExternalLink, Calendar, User, FileText, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { format } from "date-fns";

interface ArchiveRecord {
  id: string;
  original_url: string;
  title: string;
  description: string | null;
  author: string | null;
  published_date: string | null;
  storage_path: string;
  archived_at: string;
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

export default function ArchivePage() {
  const { archiveId } = useParams<{ archiveId: string }>();
  const [archive, setArchive] = useState<ArchiveRecord | null>(null);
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

        setArchive(archiveRecord as ArchiveRecord);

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
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="flex flex-col items-center gap-4">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
          <p className="text-muted-foreground">Loading archive...</p>
        </div>
      </div>
    );
  }

  if (error || !archive || !content) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] gap-4">
        <FileText className="h-16 w-16 text-muted-foreground/50" />
        <h1 className="text-2xl font-semibold">Archive Not Found</h1>
        <p className="text-muted-foreground">
          {error || "The requested archive could not be found."}
        </p>
        <Button asChild variant="outline">
          <Link to="/">
            <ArrowLeft className="h-4 w-4 mr-2" />
            Go Home
          </Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto py-8 px-4">
      {/* Header */}
      <div className="mb-8">
        <div className="flex items-center gap-2 mb-4">
          <Badge variant="secondary" className="text-xs">
            📦 Archived Content
          </Badge>
        </div>

        <h1 className="text-3xl font-bold mb-4">{content.title}</h1>

        {/* Metadata bar */}
        <div className="flex flex-wrap items-center gap-4 text-sm text-muted-foreground mb-4">
          {content.metadata.author && (
            <div className="flex items-center gap-1.5">
              <User className="h-4 w-4" />
              <span>{content.metadata.author}</span>
            </div>
          )}
          {content.metadata.publishedDate && (
            <div className="flex items-center gap-1.5">
              <Calendar className="h-4 w-4" />
              <span>{content.metadata.publishedDate}</span>
            </div>
          )}
          <div className="flex items-center gap-1.5">
            <FileText className="h-4 w-4" />
            <span>{content.metadata.wordCount.toLocaleString()} words</span>
          </div>
        </div>

        {/* Archive info box */}
        <div className="bg-muted/50 border rounded-lg p-4 mb-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1">
              <p className="text-sm text-muted-foreground">
                <span className="font-medium text-foreground">Archived:</span>{" "}
                {format(new Date(content.archivedAt), "MMMM d, yyyy 'at' h:mm a")}
              </p>
              <p className="text-sm text-muted-foreground truncate max-w-lg">
                <span className="font-medium text-foreground">Original:</span>{" "}
                {content.originalUrl}
              </p>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => window.open(content.originalUrl, '_blank')}
              className="shrink-0"
            >
              <ExternalLink className="h-4 w-4 mr-2" />
              Visit Original
            </Button>
          </div>
        </div>
      </div>

      {/* Content */}
      <div className="prose prose-neutral dark:prose-invert max-w-none">
        {content.textContent.split('\n').map((paragraph, index) => {
          const trimmed = paragraph.trim();
          if (!trimmed) return null;
          
          // Handle markdown headers
          if (trimmed.startsWith('# ')) {
            return <h1 key={index} className="text-2xl font-bold mt-8 mb-4">{trimmed.slice(2)}</h1>;
          }
          if (trimmed.startsWith('## ')) {
            return <h2 key={index} className="text-xl font-semibold mt-6 mb-3">{trimmed.slice(3)}</h2>;
          }
          if (trimmed.startsWith('### ')) {
            return <h3 key={index} className="text-lg font-medium mt-4 mb-2">{trimmed.slice(4)}</h3>;
          }
          
          // Handle list items
          if (trimmed.startsWith('- ') || trimmed.startsWith('* ')) {
            return (
              <li key={index} className="ml-4 text-foreground/90">
                {trimmed.slice(2)}
              </li>
            );
          }
          
          // Regular paragraphs
          return (
            <p key={index} className="mb-4 text-foreground/90 leading-relaxed">
              {trimmed}
            </p>
          );
        })}
      </div>

      {/* Footer */}
      <div className="mt-12 pt-8 border-t">
        <p className="text-sm text-muted-foreground text-center">
          This is an archived copy of content from{" "}
          <a 
            href={content.originalUrl} 
            target="_blank" 
            rel="noopener noreferrer"
            className="text-primary hover:underline"
          >
            {new URL(content.originalUrl).hostname}
          </a>
          . The original page may have changed or been removed.
        </p>
      </div>
    </div>
  );
}
