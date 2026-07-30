import { useEffect, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Button } from "@/components/ui/button";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import type { LinkedDocument } from "@/contexts/ProjectsContext";
import { api, MCL_SOURCE_ID } from "@/lib/api";
import { PaginationControls } from "@/components/library-v2/PaginationControls";

interface BulkLinkSectionsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  linkedDoc: LinkedDocument;
  onSectionView: (docId: string) => void;
}

const PAGE_SIZE = 25;

export function BulkLinkSectionsDialog({
  open,
  onOpenChange,
  linkedDoc,
  onSectionView,
}: BulkLinkSectionsDialogProps) {
  const [page, setPage] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [sections, setSections] = useState<Array<{ id: string; sectionNumber: string; title: string }>>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setPage(1);
  }, [open, linkedDoc.id]);

  useEffect(() => {
    if (!open || !linkedDoc.chapter) return;

    let cancelled = false;
    const load = async () => {
      setIsLoading(true);
      setError(null);
      try {
        const response = await api.getFilteredDocuments(MCL_SOURCE_ID, {
          chapters: [linkedDoc.chapter!],
          statutes: linkedDoc.linkScope === 'act' && linkedDoc.actName
            ? [linkedDoc.actName]
            : undefined,
          page,
          page_size: PAGE_SIZE,
        });
        if (cancelled) return;
        setTotalCount(response.total_count);
        setTotalPages(response.total_pages || Math.ceil(response.total_count / PAGE_SIZE));
        setSections(
          (response.documents || []).map((doc: any) => {
            const content = doc.content || doc;
            return {
              id: String(content._id ?? doc.id ?? ''),
              sectionNumber: content.section_number || doc.section_number || '',
              title: content.title || doc.title || 'Untitled',
            };
          }).filter((s: { id: string }) => !!s.id)
        );
      } catch (err) {
        console.error('Error loading bulk-linked sections:', err);
        if (!cancelled) {
          setError('Failed to load sections');
          toast.error('Failed to load sections');
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };

    load();
    return () => {
      cancelled = true;
    };
  }, [open, linkedDoc, page]);

  const scopeLabel =
    linkedDoc.linkScope === 'act'
      ? linkedDoc.actName || 'Public Act'
      : `MCL Chapter ${linkedDoc.chapter}`;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="pr-6">{linkedDoc.title}</DialogTitle>
          <DialogDescription>
            {scopeLabel}
            {totalCount > 0 ? ` — ${totalCount} ${totalCount === 1 ? 'section' : 'sections'}` : ''}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          {isLoading ? (
            <div className="flex items-center justify-center py-10">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          ) : error ? (
            <p className="text-sm text-destructive py-6 text-center">{error}</p>
          ) : sections.length === 0 ? (
            <p className="text-sm text-muted-foreground py-6 text-center">No sections found.</p>
          ) : (
            <ScrollArea className="max-h-[360px]">
              <div className="space-y-1 pr-3">
                {sections.map((section) => (
                  <Button
                    key={section.id}
                    variant="ghost"
                    className="w-full justify-start h-auto py-2 px-3"
                    onClick={() => {
                      onSectionView(section.id);
                      onOpenChange(false);
                    }}
                  >
                    <span className="text-left truncate">
                      <span className="font-medium">{section.sectionNumber}</span>
                      {section.title ? (
                        <span className="text-muted-foreground"> — {section.title}</span>
                      ) : null}
                    </span>
                  </Button>
                ))}
              </div>
            </ScrollArea>
          )}

          {totalPages > 1 && (
            <PaginationControls
              currentPage={page}
              totalPages={totalPages}
              totalCount={totalCount}
              itemsPerPage={PAGE_SIZE}
              onPageChange={setPage}
              compact
            />
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
