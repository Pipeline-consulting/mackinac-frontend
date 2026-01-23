import { useState, useRef, useCallback } from "react";
import { Search, Plus, Loader2, FileText, Scale, Link2, Upload, Archive } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { api, MCL_SOURCE_ID, MAC_SOURCE_ID } from "@/lib/api";
import { LinkedDocument } from "@/contexts/ProjectsContext";
import { cn } from "@/lib/utils";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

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

type TabType = 'library' | 'url' | 'upload';

interface AddFileDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectId: string;
  existingDocIds: string[];
  onLibraryDocumentAdd: (doc: Omit<LinkedDocument, 'id' | 'projectId' | 'linkedAt'>) => void;
  onUrlAdd: (url: string, title: string, archiveId?: string) => void;
  onFilesAdd: (files: File[]) => void;
}

export function AddFileDialog({
  open,
  onOpenChange,
  projectId,
  existingDocIds,
  onLibraryDocumentAdd,
  onUrlAdd,
  onFilesAdd,
}: AddFileDialogProps) {
  const [activeTab, setActiveTab] = useState<TabType>('library');
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResult[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const [urlInput, setUrlInput] = useState("");
  const [urlTitle, setUrlTitle] = useState("");
  const [isArchiving, setIsArchiving] = useState(false);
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
    setActiveTab('library');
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
    });
    setQuery("");
    setResults([]);
    setHasSearched(false);
  };

  const handleAddUrl = async () => {
    if (!urlInput.trim()) return;
    
    setIsArchiving(true);
    try {
      // Call the archive-url edge function
      const { data, error } = await supabase.functions.invoke('archive-url', {
        body: { 
          url: urlInput.trim(), 
          projectId,
          title: urlTitle.trim() || undefined
        }
      });

      if (error) {
        console.error('Archive error:', error);
        // Still add the link, but without archive
        onUrlAdd(urlInput.trim(), urlTitle.trim() || urlInput.trim());
        toast.warning("Link added but archiving failed", {
          description: "The original link was saved. You can try archiving again later."
        });
      } else {
        // Success - add with archive ID
        onUrlAdd(urlInput.trim(), data.title || urlTitle.trim() || urlInput.trim(), data.archiveId);
        toast.success("Link archived successfully", {
          description: `Permalink: /archive/${data.archiveId}`
        });
      }
      
      setUrlInput("");
      setUrlTitle("");
      handleOpenChange(false);
    } catch (err) {
      console.error('Archive request error:', err);
      // Add link without archive on error
      onUrlAdd(urlInput.trim(), urlTitle.trim() || urlInput.trim());
      toast.warning("Link added but archiving failed");
      setUrlInput("");
      setUrlTitle("");
      handleOpenChange(false);
    } finally {
      setIsArchiving(false);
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

  const tabs: { id: TabType; label: string; icon: React.ReactNode }[] = [
    { id: 'library', label: 'Search Library', icon: <Search className="h-4 w-4" /> },
    { id: 'url', label: 'Add URL/Link', icon: <Link2 className="h-4 w-4" /> },
    { id: 'upload', label: 'Upload File', icon: <Upload className="h-4 w-4" /> },
  ];

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>Add File</DialogTitle>
        </DialogHeader>

        {/* Tab Selector */}
        <div className="flex gap-1 p-1 bg-muted rounded-lg">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={cn(
                "flex-1 flex items-center justify-center gap-2 px-3 py-2 rounded-md text-sm font-medium transition-colors",
                activeTab === tab.id
                  ? "bg-background text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              {tab.icon}
              {tab.label}
            </button>
          ))}
        </div>

        {/* Tab Content */}
        <div className="min-h-[300px]">
          {/* Search Library Tab */}
          {activeTab === 'library' && (
            <div className="space-y-3">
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

              <div className="border rounded-lg max-h-60 overflow-y-auto">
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
                  <div className="divide-y">
                    {results.map((result) => {
                      const alreadyLinked = isAlreadyLinked(result.docId);
                      return (
                        <div
                          key={result.docId}
                          className={cn(
                            "flex items-start gap-3 px-3 py-2.5 hover:bg-muted/50 transition-colors",
                            alreadyLinked && "opacity-50"
                          )}
                        >
                          <div className="mt-0.5">
                            {result.sourceType === 'mcl' ? (
                              <Scale className="h-4 w-4 text-primary" />
                            ) : (
                              <FileText className="h-4 w-4 text-secondary-foreground" />
                            )}
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2">
                              <span className={cn(
                                "text-xs font-medium px-1.5 py-0.5 rounded",
                                result.sourceType === 'mcl' 
                                  ? "bg-primary/10 text-primary" 
                                  : "bg-secondary text-secondary-foreground"
                              )}>
                                {result.sourceType === 'mcl' ? 'Law' : 'Code'}
                              </span>
                              <span className="text-xs text-muted-foreground">
                                {result.sourceType === 'mcl' 
                                  ? result.sectionNumber 
                                  : result.ruleStart}
                              </span>
                            </div>
                            <p className="text-sm font-medium truncate mt-0.5">{result.title}</p>
                            {result.description && (
                              <p className="text-xs text-muted-foreground line-clamp-1 mt-0.5">
                                {result.description}
                              </p>
                            )}
                          </div>
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-7 px-2 shrink-0"
                            onClick={() => handleAddLibraryDoc(result)}
                            disabled={alreadyLinked}
                          >
                            {alreadyLinked ? (
                              <span className="text-xs text-muted-foreground">Added</span>
                            ) : (
                              <>
                                <Plus className="h-3.5 w-3.5 mr-1" />
                                <span className="text-xs">Add</span>
                              </>
                            )}
                          </Button>
                        </div>
                      );
                    })}
                  </div>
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
                  onChange={(e) => setUrlInput(e.target.value)}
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
              <p className="text-xs text-muted-foreground mt-3 flex items-center gap-1.5 justify-center">
                <Archive className="h-3.5 w-3.5" />
                Links are automatically archived for permanent access
              </p>
              <Button
                onClick={handleAddUrl}
                disabled={!urlInput.trim() || isArchiving}
                className="w-full"
              >
                {isArchiving ? (
                  <>
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    Archiving...
                  </>
                ) : (
                  <>
                    <Archive className="h-4 w-4 mr-2" />
                    Add & Archive Link
                  </>
                )}
              </Button>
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