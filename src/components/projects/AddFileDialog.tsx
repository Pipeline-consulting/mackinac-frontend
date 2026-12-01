import { useState, useRef, useCallback, useEffect } from "react";
import { Search, Plus, Loader2, FileText, Scale, Link2, Upload, Archive } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { api, MCL_SOURCE_ID, MAC_SOURCE_ID } from "@/lib/api";
import { LinkedDocument } from "@/contexts/ProjectsContext";
import { cn } from "@/lib/utils";
import { supabase } from "@/integrations/supabase/client";
import { findSavedLink } from "@/utils/savedLinks";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

interface SearchResult {
  docId: string;
  sourceId: string;
  sourceType: 'mcl' | 'mac';
  title: string;
  sectionNumber?: string;
  ruleStart?: string;
  ruleEnd?: string;
  description: string;
}

export type TabType = 'library' | 'url' | 'upload';

/** "Nov 24, 2026", or nothing when the date cannot be read. */
function formatSavedDate(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime())
    ? ""
    : date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

interface AddFileDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  defaultTab?: TabType;
  projectId: string;
  existingDocIds: string[];
  /** The project's saved links, so adding one it already has asks first (PIP-1618). */
  existingLinks?: ReadonlyArray<{ url: string; title: string; addedAt: string }>;
  onLibraryDocumentAdd: (doc: Omit<LinkedDocument, 'id' | 'projectId' | 'linkedAt'>) => void;
  onUrlAdd: (url: string, title: string, archiveId?: string) => Promise<string>; // Returns the link ID
  onUrlArchiveComplete: (linkId: string, archiveId: string, title?: string) => void;
  onUrlArchiveFailed: (linkId: string) => void;
  onFilesAdd: (files: File[]) => void;
}

export function AddFileDialog({
  open,
  onOpenChange,
  defaultTab,
  projectId,
  existingDocIds,
  existingLinks = [],
  onLibraryDocumentAdd,
  onUrlAdd,
  onUrlArchiveComplete,
  onUrlArchiveFailed,
  onFilesAdd,
}: AddFileDialogProps) {
  const [activeTab, setActiveTab] = useState<TabType>(defaultTab || 'library');

  // Sync activeTab when dialog opens with a new defaultTab
  useEffect(() => {
    if (open && defaultTab) setActiveTab(defaultTab);
  }, [open, defaultTab]);

  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResult[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const [urlInput, setUrlInput] = useState("");
  const [urlTitle, setUrlTitle] = useState("");
  // The saved link the typed address repeats, while the user is asked what to do.
  const [duplicateOf, setDuplicateOf] = useState<{ title: string; addedAt: string } | null>(null);
  // A save in flight: a second click before it lands would save the link twice.
  const [isSavingUrl, setIsSavingUrl] = useState(false);
  const savingUrlRef = useRef(false);
  const [isDragging, setIsDragging] = useState(false);
  const dragCounter = useRef(0);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const debounceRef = useRef<NodeJS.Timeout | null>(null);

  const resetState = () => {
    setQuery("");
    setResults([]);
    setHasSearched(false);
    setUrlInput("");
    setUrlTitle("");
    setDuplicateOf(null);
    setActiveTab(defaultTab || 'library');
  };

  const handleOpenChange = (newOpen: boolean) => {
    if (!newOpen) {
      resetState();
    }
    onOpenChange(newOpen);
  };

  const searchLibrary = useCallback(async (searchQuery: string) => {
    if (!searchQuery.trim()) {
      setResults([]);
      setHasSearched(false);
      return;
    }

    setIsLoading(true);
    setHasSearched(true);
    try {
      const [mclResults, macResults] = await Promise.all([
        api.searchSourceDocuments(MCL_SOURCE_ID, searchQuery, 1, 10).catch(() => ({ documents: [] })),
        api.searchSourceDocuments(MAC_SOURCE_ID, searchQuery, 1, 10).catch(() => ({ documents: [] })),
      ]);

      const transformedResults: SearchResult[] = [];

      if (mclResults.documents) {
        mclResults.documents.forEach((doc: any) => {
          const content = doc.content || doc;
          const docId = content._id || doc.id;
          const title = content.title || content.section_title || 'Untitled';
          const sectionNumber = title.split(' ')[0];
          const actDescription = content.act_info?.act_description || '';
          
          transformedResults.push({
            docId,
            sourceId: MCL_SOURCE_ID,
            sourceType: 'mcl',
            title,
            sectionNumber,
            description: actDescription,
          });
        });
      }

      if (macResults.documents) {
        macResults.documents.forEach((doc: any) => {
          const content = doc.content || doc;
          const docId = content._id || doc.id;
          const title = content.title || content.rule_title || `${content.department || ''} - ${content.bureau || ''}`.trim() || 'Untitled';
          
          transformedResults.push({
            docId,
            sourceId: MAC_SOURCE_ID,
            sourceType: 'mac',
            title,
            ruleStart: content.rule_start,
            ruleEnd: content.rule_end,
            description: content.department || '',
          });
        });
      }

      setResults(transformedResults);
    } catch (error) {
      console.error("Library search error:", error);
      setResults([]);
    } finally {
      setIsLoading(false);
    }
  }, []);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    setQuery(value);

    if (debounceRef.current) {
      clearTimeout(debounceRef.current);
    }
    debounceRef.current = setTimeout(() => {
      searchLibrary(value);
    }, 300);
  };

  const handleAddLibraryDoc = (result: SearchResult) => {
    onLibraryDocumentAdd({
      docId: result.docId,
      sourceId: result.sourceId,
      sourceType: result.sourceType,
      title: result.title,
      sectionNumber: result.sectionNumber,
      ruleStart: result.ruleStart,
      ruleEnd: result.ruleEnd,
      description: result.description,
      linkScope: 'section',
    });
    setQuery("");
    setResults([]);
    setHasSearched(false);
  };

  // Nothing is saved until the user picks: an address the project already
  // holds shows a note with "Add anyway" and "Cancel" first.
  const handleAddUrl = () => {
    if (!urlInput.trim()) return;
    const saved = findSavedLink(existingLinks, urlInput);
    if (saved) {
      setDuplicateOf({ title: saved.title, addedAt: saved.addedAt });
      return;
    }
    void saveUrl();
  };

  const saveUrl = async () => {
    // The ref, not the state: a double click lands before the state updates.
    if (!urlInput.trim() || savingUrlRef.current) return;

    const url = urlInput.trim();
    const title = urlTitle.trim() || url;

    // Immediately add the link with pending status and close the modal
    savingUrlRef.current = true;
    setIsSavingUrl(true);
    let linkId: string;
    try {
      linkId = await onUrlAdd(url, title);
    } catch (err) {
      // Nothing else reports a failed save: keep the dialog and its text open.
      console.error('Add URL failed:', err);
      toast.error("Could not add the link. Try again.");
      return;
    } finally {
      savingUrlRef.current = false;
      setIsSavingUrl(false);
    }
    // `addProjectLink` reports its own failure ("Failed to add link") and
    // returns no id: keep the dialog and the typed address, and archive nothing.
    if (!linkId) return;
    setUrlInput("");
    setUrlTitle("");
    handleOpenChange(false);
    
    // Archive in the background
    try {
      const { data, error } = await supabase.functions.invoke('archive-url', {
        body: { 
          url, 
          projectId,
          title: urlTitle.trim() || undefined
        }
      });

      if (error) {
        console.error('Archive error:', error);
        onUrlArchiveFailed(linkId);
        toast.warning("Archiving failed", {
          description: "The link was saved but couldn't be archived. You can try again later."
        });
      } else {
        // Success - update with archive ID
        onUrlArchiveComplete(linkId, data.archiveId, data.title);
        toast.success("Link archived successfully");
      }
    } catch (err) {
      console.error('Archive request error:', err);
      onUrlArchiveFailed(linkId);
      toast.warning("Archiving failed", {
        description: "The link was saved but couldn't be archived."
      });
    }
  };

  const handleDragEnter = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    dragCounter.current++;
    if (e.dataTransfer.types.includes("Files")) {
      setIsDragging(true);
    }
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    dragCounter.current--;
    if (dragCounter.current === 0) {
      setIsDragging(false);
    }
  }, []);

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
  }, []);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    dragCounter.current = 0;
    setIsDragging(false);
    
    const droppedFiles = Array.from(e.dataTransfer.files);
    if (droppedFiles.length > 0) {
      onFilesAdd(droppedFiles);
      handleOpenChange(false);
    }
  }, [onFilesAdd]);

  const handleFileInput = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFiles = e.target.files ? Array.from(e.target.files) : [];
    if (selectedFiles.length > 0) {
      onFilesAdd(selectedFiles);
      handleOpenChange(false);
    }
    e.target.value = "";
  }, [onFilesAdd]);

  const isAlreadyLinked = (docId: string) => existingDocIds.includes(docId);

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-w-lg max-h-[min(70vh,520px)] overflow-hidden flex flex-col">
        <DialogHeader>
          <DialogTitle>
            {activeTab === 'library' ? 'Search Library' : activeTab === 'url' ? 'Add URL' : 'Upload File'}
          </DialogTitle>
        </DialogHeader>

        {/* Tab Content */}
        <div className="flex min-h-0 flex-1 flex-col w-full">
          {/* Search Library Tab */}
          {activeTab === 'library' && (
            <div className="flex min-h-0 h-full flex-col gap-3 w-full overflow-hidden">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Search MCL or MAC documents..."
                  value={query}
                  onChange={handleInputChange}
                  className="pl-9 pr-9"
                  autoFocus
                />
                {isLoading && (
                  <Loader2 className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 animate-spin text-muted-foreground" />
                )}
              </div>

              <div className="border rounded-lg flex-1 min-h-0 w-full overflow-auto bg-white">
                {results.length === 0 && hasSearched && !isLoading ? (
                  <div className="p-4 text-center text-muted-foreground text-sm">
                    No documents found for "{query}"
                  </div>
                ) : results.length === 0 && !hasSearched ? (
                  <div className="p-8 text-center text-muted-foreground text-sm">
                    <Scale className="h-8 w-8 mx-auto mb-2 opacity-50" />
                    Start typing to search Michigan Compiled Laws (MCL) and Michigan Administrative Code (MAC)
                  </div>
                ) : (
                  <Table className="table-fixed w-full">
                    <TableHeader className="sticky top-0 z-10 bg-white">
                      <TableRow>
                        <TableHead className="w-[88px]">Type</TableHead>
                        <TableHead className="w-[170px]">Citation</TableHead>
                        <TableHead>Title</TableHead>
                        <TableHead className="hidden sm:table-cell">Source</TableHead>
                        <TableHead className="w-[90px] text-right">Action</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {results.map((result) => {
                        const alreadyLinked = isAlreadyLinked(result.docId);
                        const citation =
                          result.sourceType === "mcl"
                            ? result.sectionNumber || "N/A"
                            : result.ruleStart && result.ruleEnd
                              ? `${result.ruleStart}-${result.ruleEnd}`
                              : result.ruleStart || "N/A";

                        return (
                          <TableRow
                            key={result.docId}
                            onClick={() => !alreadyLinked && handleAddLibraryDoc(result)}
                            className={cn(
                              alreadyLinked
                                ? "opacity-50 cursor-not-allowed"
                                : "cursor-pointer hover:bg-muted/40"
                            )}
                          >
                            <TableCell>
                              <span
                                className={cn(
                                  "inline-flex rounded-md px-2 py-0.5 text-xs font-medium",
                                  result.sourceType === "mcl"
                                    ? "bg-primary/10 text-primary"
                                    : "bg-secondary text-secondary-foreground"
                                )}
                              >
                                {result.sourceType === "mcl" ? "Law" : "Code"}
                              </span>
                            </TableCell>
                            <TableCell className="truncate text-xs text-muted-foreground" title={citation}>
                              {citation}
                            </TableCell>
                            <TableCell className="truncate font-medium" title={result.title}>
                              {result.title}
                            </TableCell>
                            <TableCell className="hidden sm:table-cell truncate text-xs text-muted-foreground" title={result.description}>
                              {result.description || "No source details"}
                            </TableCell>
                            <TableCell className="text-right">
                              {alreadyLinked ? (
                                <span className="text-xs text-muted-foreground">Added</span>
                              ) : (
                                <Plus className="ml-auto h-4 w-4 text-muted-foreground" />
                              )}
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                )}
              </div>
            </div>
          )}

          {/* Add URL Tab */}
          {activeTab === 'url' && (
            <div className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="url">URL</Label>
                <Input
                  id="url"
                  placeholder="https://example.com/document"
                  value={urlInput}
                  onChange={(e) => {
                    setUrlInput(e.target.value);
                    setDuplicateOf(null);
                  }}
                  autoFocus
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="title">Title (optional)</Label>
                <Input
                  id="title"
                  placeholder="Enter a descriptive title"
                  value={urlTitle}
                  onChange={(e) => setUrlTitle(e.target.value)}
                />
              </div>
              {duplicateOf ? (
                <div role="alert" className="space-y-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm">
                  <p>
                    This link is already in this project:{" "}
                    <span className="font-medium">{duplicateOf.title}</span>
                    {formatSavedDate(duplicateOf.addedAt) && (
                      <span className="text-muted-foreground"> (saved {formatSavedDate(duplicateOf.addedAt)})</span>
                    )}
                  </p>
                  <div className="flex gap-2">
                    <Button type="button" size="sm" disabled={isSavingUrl} onClick={() => void saveUrl()}>
                      Add anyway
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={isSavingUrl}
                      onClick={() => setDuplicateOf(null)}
                    >
                      Cancel
                    </Button>
                  </div>
                </div>
              ) : (
                <>
                  <p className="text-xs text-muted-foreground mt-3 flex items-center gap-1.5 justify-center">
                    <Archive className="h-3.5 w-3.5" />
                    Links are automatically archived for permanent access
                  </p>
                  <Button
                    onClick={handleAddUrl}
                    disabled={!urlInput.trim() || isSavingUrl}
                    className="w-full"
                  >
                    <Archive className="h-4 w-4 mr-2" />
                    Add & Archive Link
                  </Button>
                </>
              )}
            </div>
          )}

          {/* Upload File Tab */}
          {activeTab === 'upload' && (
            <div
              className={cn(
                "relative border-2 border-dashed rounded-lg p-8 text-center transition-colors",
                isDragging ? "border-primary bg-primary/5" : "border-border"
              )}
              onDragEnter={handleDragEnter}
              onDragLeave={handleDragLeave}
              onDragOver={handleDragOver}
              onDrop={handleDrop}
            >
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept=".pdf,.doc,.docx,.txt,.md,.csv,.xls,.xlsx"
                onChange={handleFileInput}
                className="sr-only"
              />
              
              <Upload className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
              <h3 className="text-lg font-medium mb-1">
                {isDragging ? "Drop files here" : "Drag and drop files"}
              </h3>
              <p className="text-muted-foreground text-sm mb-4">
                or click the button below to browse
              </p>
              <Button
                variant="outline"
                onClick={() => fileInputRef.current?.click()}
              >
                <Upload className="h-4 w-4 mr-2" />
                Choose Files
              </Button>
              <p className="text-xs text-muted-foreground mt-4">
                Supported: PDF, DOC, DOCX, TXT, MD, CSV, XLS, XLSX
              </p>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}