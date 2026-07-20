import { useState, useRef, useEffect, useCallback } from "react";
import { Search, Plus, Loader2, FileText, Scale } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { api, MCL_SOURCE_ID, MAC_SOURCE_ID } from "@/lib/api";
import { LinkedDocument } from "@/contexts/ProjectsContext";
import { cn } from "@/lib/utils";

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

interface LibrarySearchDropdownProps {
  projectId: string;
  existingDocIds: string[];
  onDocumentAdd: (doc: Omit<LinkedDocument, 'id' | 'projectId' | 'linkedAt'>) => void;
}

export function LibrarySearchDropdown({ projectId, existingDocIds, onDocumentAdd }: LibrarySearchDropdownProps) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResult[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const debounceRef = useRef<NodeJS.Timeout | null>(null);

  // Close dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const searchLibrary = useCallback(async (searchQuery: string) => {
    if (!searchQuery.trim()) {
      setResults([]);
      setIsOpen(false);
      setHasSearched(false);
      return;
    }

    setIsLoading(true);
    setHasSearched(true);
    try {
      // Search both MCL and MAC sources in parallel
      const [mclResults, macResults] = await Promise.all([
        api.searchSourceDocuments(MCL_SOURCE_ID, searchQuery, 1, 10).catch(() => ({ documents: [] })),
        api.searchSourceDocuments(MAC_SOURCE_ID, searchQuery, 1, 10).catch(() => ({ documents: [] })),
      ]);

      const transformedResults: SearchResult[] = [];

      // Transform MCL results - data is nested in content object
      if (mclResults.documents) {
        mclResults.documents.forEach((doc: any) => {
          const content = doc.content || doc;
          const docId = content._id || doc.id;
          const title = content.title || content.section_title || 'Untitled';
          const sectionNumber =
            content.section_number ||
            doc.section_number ||
            content.sectionNumber ||
            '';
          const actDescription = content.act_info?.act_description || '';
          
          transformedResults.push({
            docId,
            sourceId: MCL_SOURCE_ID,
            sourceType: 'mcl',
            title,
            sectionNumber: sectionNumber || undefined,
            description: content.act_info?.act_document || actDescription,
          });
        });
      }

      // Transform MAC results - data is nested in content object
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
      setIsOpen(true);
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

    // Debounce search
    if (debounceRef.current) {
      clearTimeout(debounceRef.current);
    }
    debounceRef.current = setTimeout(() => {
      searchLibrary(value);
    }, 300);
  };

  const handleAdd = (result: SearchResult) => {
    onDocumentAdd({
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
    setIsOpen(false);
    setHasSearched(false);
  };

  const isAlreadyLinked = (docId: string) => existingDocIds.includes(docId);

  return (
    <div ref={containerRef} className="relative flex-1 max-w-sm">
      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <Input
          placeholder="Search in Library..."
          value={query}
          onChange={handleInputChange}
          onFocus={() => results.length > 0 && setIsOpen(true)}
          className="pl-9 pr-9"
        />
        {isLoading && (
          <Loader2 className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 animate-spin text-muted-foreground" />
        )}
      </div>

      {/* Results Dropdown */}
      {isOpen && (
        <div className="absolute top-full left-0 right-0 mt-1 z-50 bg-popover border border-border rounded-lg shadow-lg max-h-80 overflow-y-auto">
          {results.length === 0 && hasSearched && !isLoading ? (
            <div className="p-4 text-center text-muted-foreground text-sm">
              No documents found for "{query}"
            </div>
          ) : (
            <div className="py-1">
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
                      onClick={() => handleAdd(result)}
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
      )}
    </div>
  );
}
