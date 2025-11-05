import { useState, useEffect, useMemo, useCallback } from "react";
import { useSearchParams } from "react-router-dom";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { Search, BookOpen, Menu, Loader2 } from "lucide-react";
import { api } from "@/lib/api";
import { toast } from "sonner";
import { useSavedRegulations } from "@/contexts/SavedRegulationsContext";
import { useSavedFolders } from "@/contexts/SavedFoldersContext";
import { SaveToFolderDialog } from "@/components/SaveToFolderDialog";
import { formatLocalDate } from "@/utils/dateUtils";
import { ModeSelector } from "@/components/library-v2/ModeSelector";
import { MACNavigation } from "@/components/library-v2/MACNavigation";
import { MCLNavigation } from "@/components/library-v2/MCLNavigation";
import { MCLChapterTable } from "@/components/library-v2/MCLChapterTable";
import { MCLStatuteTable } from "@/components/library-v2/MCLStatuteTable";
import { CombinedResults } from "@/components/library-v2/CombinedResults";
import { DocumentGrid } from "@/components/library-v2/DocumentGrid";
import { SearchResultsTable } from "@/components/library-v2/SearchResultsTable";
import { MACDocumentTable } from "@/components/library-v2/MACDocumentTable";
import { MCLDocumentTable } from "@/components/library-v2/MCLDocumentTable";
import { PaginationControls } from "@/components/library-v2/PaginationControls";
import { LoadingProgress } from "@/components/library-v2/LoadingProgress";
import { MCL_CHAPTER_DESCRIPTIONS } from "@/data/mclChapterDescriptions";

export default function LibraryV2Page() {
  // URL state management
  const [searchParams, setSearchParams] = useSearchParams();
  
  // Mode state
  const [searchMode, setSearchMode] = useState<'combined' | 'mac' | 'mcl'>('combined');
  
  // Data sources
  const [sources, setSources] = useState<any[]>([]);
  const [macSourceId, setMacSourceId] = useState<string>('');
  const [mclSourceId, setMclSourceId] = useState<string>('');
  
  // Search & pagination
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [documents, setDocuments] = useState<any[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [loadingType, setLoadingType] = useState<'hierarchy' | 'search' | null>(null);
  const [loadingProgress, setLoadingProgress] = useState({ current: 0, total: 0 });
  const itemsPerPage = 12;
  const [macEntriesPerPage, setMacEntriesPerPage] = useState(() => {
    const saved = localStorage.getItem('library-mac-entries-per-page');
    return saved ? parseInt(saved) : 10;
  });
  const [mclEntriesPerPage, setMclEntriesPerPage] = useState(() => {
    const saved = localStorage.getItem('library-mcl-entries-per-page');
    return saved ? parseInt(saved) : 25;
  });
  
  // Combined mode state
  const [sourceFilter, setSourceFilter] = useState<'both' | 'code' | 'law'>('both');
  const [combinedCounts, setCombinedCounts] = useState({ code: 0, law: 0 });
  
  // MAC hierarchy state
  const [macHierarchy, setMacHierarchy] = useState<Record<string, Record<string, any[]>>>({});
  const [selectedDepartment, setSelectedDepartment] = useState<string>('');
  const [selectedBureau, setSelectedBureau] = useState<string>('');
  
  // MCL hierarchy state
  const [mclHierarchy, setMclHierarchy] = useState<any[]>([]);
  const [mclHierarchyLoading, setMclHierarchyLoading] = useState(false);
  const [mclHierarchyLoaded, setMclHierarchyLoaded] = useState(false);
  const [expandedChapters, setExpandedChapters] = useState<Set<string>>(new Set());
  const [expandedStatutes, setExpandedStatutes] = useState<Set<string>>(new Set());
  const [selectedChapter, setSelectedChapter] = useState<string>('');
  const [selectedStatute, setSelectedStatute] = useState<string>('');
  const [mclViewMode, setMclViewMode] = useState<'chapters' | 'statutes' | 'sections'>('chapters');
  
  // Mobile navigation
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  
  // Saved regulations
  const { savedRegulations, toggleSavedRegulation, isSaved } = useSavedRegulations();
  const { addRegulationToFolder } = useSavedFolders();
  
  // Save to folder dialog state
  const [saveDialogOpen, setSaveDialogOpen] = useState(false);
  const [pendingRegulationId, setPendingRegulationId] = useState<string | null>(null);
  
  // Persist entries per page settings
  useEffect(() => {
    localStorage.setItem('library-mac-entries-per-page', macEntriesPerPage.toString());
  }, [macEntriesPerPage]);

  useEffect(() => {
    localStorage.setItem('library-mcl-entries-per-page', mclEntriesPerPage.toString());
  }, [mclEntriesPerPage]);
  
  // Transform document helper
  const transformDocument = (doc: any, source?: 'Code' | 'Law') => {
    const content = doc.content || {};
    
    // Try multiple field names for description
    let description = 'Regulatory content';
    const possibleDescFields = [
      content.content,
      content.text,
      content.body,
      content.summary,
      content.description,
    ];
    
    for (const field of possibleDescFields) {
      if (field && typeof field === 'string' && field.trim()) {
        const cleanContent = field.replace(/\s+/g, ' ').trim();
        description = cleanContent.length > 200 ? cleanContent.substring(0, 200) + '...' : cleanContent;
        break;
      }
    }

    let title = 'Untitled Regulation';
    if (content.title && content.title !== 'undefined') {
      title = content.title;
    } else if (content.section_number) {
      title = `Section ${content.section_number}`;
    } else if (content.chapter) {
      title = `Chapter ${content.chapter}`;
    }

    let department = 'Unknown';
    if (content.bureau && content.bureau !== 'undefined') {
      department = content.bureau;
    } else if (content.department && content.department !== 'undefined') {
      department = content.department;
    }

    let division = 'Regulatory Affairs';
    if (content.act_info?.act_description) {
      division = content.act_info.act_description;
    } else if (content.chapter) {
      division = `Chapter ${content.chapter}`;
    }

    // Extract raw values from API - use correct field names with multiple fallbacks
    // MAC API provides 'start' for regulation ID (e.g., "R 336.1201")
    const regulation_id = content.start || content.regulation_id || content.regulation_number || content.rule_number || '';
    // MCL API provides 'act_info.act_document' (e.g., "Act 343 of 2016")
    const act_document = content.act_info?.act_document || '';
    // MCL API provides 'section_number' (e.g., "691.1752")
    const section_number = content.section_number || content.section || content.statute_number || '';
    // MAC API provides 'last_updated' for dates
    const filed = content.last_updated || content.filed || content.scraped_at || '';
    // Effective date not provided by MAC API
    const effective = content.effective || '';
    const searchScore = content.search_score ? ` (${content.search_score.toFixed(2)})` : '';

    return {
      id: content._id || doc.id || Math.random().toString(),
      title: title + searchScore,
      regulation_id,
      act_document,
      section_number,
      description,
      department,
      division,
      filed,
      effective,
      status: content.is_repealed ? 'Under Review' as const : 'Active' as const,
      source
    };
  };
  
  // Build MAC hierarchy (memoized)
  const buildMACHierarchy = useCallback((documents: any[]) => {
    const hierarchy: Record<string, Record<string, any[]>> = {};
    
    documents.forEach(doc => {
      const content = doc.content || {};
      const dept = content.department || 'Uncategorized';
      const bureau = content.bureau || 'Uncategorized';
      
      if (!hierarchy[dept]) hierarchy[dept] = {};
      if (!hierarchy[dept][bureau]) hierarchy[dept][bureau] = [];
      
      hierarchy[dept][bureau].push(transformDocument(doc, 'Code'));
    });
    
    return hierarchy;
  }, []);
  
  // Build MCL hierarchy (memoized)
  const buildMCLHierarchy = useCallback((documents: any[]) => {
    const chapters: Record<string, any> = {};
    
    documents.forEach(doc => {
      const content = doc.content || {};
      const chapterNum = content.chapter?.match(/\d+/)?.[0] || '0';
      const statute = content.act_info?.act_description || 'Unknown Statute';
      
      if (!chapters[chapterNum]) {
        chapters[chapterNum] = {
          id: chapterNum,
          name: `Chapter ${chapterNum}`,
          description: MCL_CHAPTER_DESCRIPTIONS[chapterNum] || '',
          statutes: {}
        };
      }
      
      if (!chapters[chapterNum].statutes[statute]) {
        chapters[chapterNum].statutes[statute] = [];
      }
      
      chapters[chapterNum].statutes[statute].push(transformDocument(doc, 'Law'));
    });
    
    return Object.values(chapters).sort((a, b) => 
      parseInt(a.id) - parseInt(b.id)
    );
  }, []);
  
  // Combined search logic (with error handling)
  const performCombinedSearch = useCallback(async (query: string, page: number) => {
    if (!macSourceId || !mclSourceId) return;
    
    setLoading(true);
    setLoadingType('search');
    try {
      const [macResults, mclResults] = await Promise.all([
        api.searchSourceDocuments(macSourceId, query, page, 6),
        api.searchSourceDocuments(mclSourceId, query, page, 6)
      ]);
      
      const combined = [
        ...macResults.documents.map(d => transformDocument(d, 'Code')),
        ...mclResults.documents.map(d => transformDocument(d, 'Law'))
      ].sort((a, b) => {
        const scoreA = parseFloat(a.title.match(/\((\d+\.\d+)\)/)?.[1] || '0');
        const scoreB = parseFloat(b.title.match(/\((\d+\.\d+)\)/)?.[1] || '0');
        return scoreB - scoreA;
      });
      
      setDocuments(combined);
      setCombinedCounts({
        code: macResults.total_count,
        law: mclResults.total_count
      });
      setTotalCount(macResults.total_count + mclResults.total_count);
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      toast.error(`Search failed: ${errorMessage}`, {
        action: {
          label: 'Retry',
          onClick: () => performCombinedSearch(query, page)
        }
      });
      setDocuments([]);
    } finally {
      setLoading(false);
      setLoadingType(null);
    }
  }, [macSourceId, mclSourceId]);
  
  // Save to folder handlers
  const handleSave = useCallback((regulationId: string) => {
    if (isSaved(regulationId)) {
      toggleSavedRegulation(regulationId);
      toast.success('Removed from saved regulations');
    } else {
      setPendingRegulationId(regulationId);
      setSaveDialogOpen(true);
    }
  }, [isSaved, toggleSavedRegulation]);

  const handleFolderSave = useCallback((folderId: string) => {
    if (pendingRegulationId) {
      addRegulationToFolder(pendingRegulationId, folderId);
      toast.success('Saved to folder');
      setSaveDialogOpen(false);
      setPendingRegulationId(null);
    }
  }, [pendingRegulationId, addRegulationToFolder]);
  
  // Mode switching handler
  const handleModeChange = useCallback((newMode: 'combined' | 'mac' | 'mcl') => {
    setSearchMode(newMode);
    setSearchQuery('');
    setDebouncedSearch('');
    setDocuments([]);
    setTotalCount(0);
    setCurrentPage(1);
    setSelectedDepartment('');
    setSelectedBureau('');
    setExpandedChapters(new Set());
    setExpandedStatutes(new Set());
    setSelectedChapter('');
    setSelectedStatute('');
    setMclViewMode('chapters');
    setSourceFilter('both');
  }, []);
  
  // Load state from URL on mount
  useEffect(() => {
    const mode = searchParams.get('mode') as 'combined' | 'mac' | 'mcl' || 'combined';
    const query = searchParams.get('q') || '';
    const page = parseInt(searchParams.get('page') || '1');
    const dept = searchParams.get('dept') || '';
    const bureau = searchParams.get('bureau') || '';
    const filter = searchParams.get('filter') as 'both' | 'code' | 'law' || 'both';
    
    // Check user preference for search mode
    const preferredMode = localStorage.getItem('library-preferred-mode') as 'combined' | 'mac' | 'mcl' | null;
    
    setSearchMode(preferredMode || mode);
    setSearchQuery(query);
    setCurrentPage(page);
    setSelectedDepartment(dept);
    setSelectedBureau(bureau);
    setSourceFilter(filter);
  }, []);
  
  // Update URL when state changes
  useEffect(() => {
    const params: Record<string, string> = { mode: searchMode };
    
    if (searchQuery) params.q = searchQuery;
    if (currentPage > 1) params.page = currentPage.toString();
    
    if (searchMode === 'mac') {
      if (selectedDepartment) params.dept = selectedDepartment;
      if (selectedBureau) params.bureau = selectedBureau;
    } else if (searchMode === 'combined') {
      if (sourceFilter !== 'both') params.filter = sourceFilter;
    }
    
    setSearchParams(params, { replace: true });
  }, [searchMode, searchQuery, currentPage, selectedDepartment, selectedBureau, sourceFilter, setSearchParams]);
  
  // Fetch sources on mount
  useEffect(() => {
    const fetchSources = async () => {
      try {
        const sources = await api.getSources();
        setSources(sources);
        
        const macSource = sources.find(s => 
          s.name.toLowerCase().includes('administrative')
        );
        const mclSource = sources.find(s => 
          s.name.toLowerCase().includes('compiled')
        );
        
        if (macSource) setMacSourceId(macSource.id);
        if (mclSource) setMclSourceId(mclSource.id);
      } catch (error) {
        toast.error('Failed to load sources');
      }
    };
    fetchSources();
  }, []);
  
  // MAC mode: Load hierarchy on first access
  useEffect(() => {
    if (searchMode === 'mac' && macSourceId && Object.keys(macHierarchy).length === 0) {
      const loadMACHierarchy = async () => {
        setLoading(true);
        setLoadingType('hierarchy');
        setLoadingProgress({ current: 0, total: 0 });
        toast.info('Loading documents, this may take 10-20 seconds...');
        try {
          const documents = await api.getAllSourceDocuments(
            macSourceId,
            (current, total) => setLoadingProgress({ current, total })
          );
          const hierarchy = buildMACHierarchy(documents);
          setMacHierarchy(hierarchy);
          toast.success(`Loaded ${documents.length} documents successfully!`);
        } catch (error) {
          const errorMessage = error instanceof Error ? error.message : 'Unknown error';
          toast.error(`Failed to load MAC hierarchy: ${errorMessage}`);
        } finally {
          setLoading(false);
          setLoadingType(null);
          setLoadingProgress({ current: 0, total: 0 });
        }
      };
      loadMACHierarchy();
    }
  }, [searchMode, macSourceId, macHierarchy, buildMACHierarchy]);
  
  // MCL mode: Load hierarchy in background (non-blocking, silent)
  useEffect(() => {
    if (searchMode === 'mcl') {
      // Clear any blocking loading states when entering MCL mode
      setLoadingType(null);
      setLoading(false);
      
      // Start background loading if needed
      if (mclSourceId && !mclHierarchyLoaded && !mclHierarchyLoading) {
        const loadMCLHierarchy = async () => {
          setMclHierarchyLoading(true);
          try {
            const documents = await api.getAllSourceDocuments(
              mclSourceId,
              (current, total) => setLoadingProgress({ current, total })
            );
            const hierarchy = buildMCLHierarchy(documents);
            setMclHierarchy(hierarchy);
            setMclHierarchyLoaded(true);
          } catch (error) {
            console.error('Background MCL load failed:', error);
          } finally {
            setMclHierarchyLoading(false);
            setLoadingProgress({ current: 0, total: 0 });
          }
        };
        loadMCLHierarchy();
      }
    }
  }, [searchMode, mclSourceId, mclHierarchyLoaded, mclHierarchyLoading, buildMCLHierarchy]);
  
  // MAC: Load documents when bureau selected
  useEffect(() => {
    if (searchMode === 'mac' && selectedDepartment && selectedBureau && !debouncedSearch) {
      const docs = macHierarchy[selectedDepartment]?.[selectedBureau] || [];
      setDocuments(docs);
      setTotalCount(docs.length);
      setCurrentPage(1);
    }
  }, [searchMode, selectedDepartment, selectedBureau, macHierarchy, debouncedSearch]);
  
  // Search debounce
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchQuery);
      setCurrentPage(1);
    }, 500);
    return () => clearTimeout(timer);
  }, [searchQuery]);
  
  // Search effect
  useEffect(() => {
    if (searchMode === 'combined' && debouncedSearch.length >= 3) {
      performCombinedSearch(debouncedSearch, currentPage);
    } else if (searchMode === 'mac' && debouncedSearch.length >= 3 && macSourceId) {
      setLoading(true);
      setLoadingType('search');
      api.searchSourceDocuments(macSourceId, debouncedSearch, currentPage, itemsPerPage)
        .then(result => {
          setDocuments(result.documents.map(d => transformDocument(d, 'Code')));
          setTotalCount(result.total_count);
        })
        .catch((error) => {
          const errorMessage = error instanceof Error ? error.message : 'Unknown error';
          toast.error(`Search failed: ${errorMessage}`, {
            action: {
              label: 'Retry',
              onClick: () => setDebouncedSearch('')
            }
          });
        })
        .finally(() => {
          setLoading(false);
          setLoadingType(null);
        });
    } else if (searchMode === 'mcl' && debouncedSearch.length >= 3 && mclSourceId) {
      setLoading(true);
      setLoadingType('search');
      api.searchSourceDocuments(mclSourceId, debouncedSearch, currentPage, itemsPerPage)
        .then(result => {
          setDocuments(result.documents.map(d => transformDocument(d, 'Law')));
          setTotalCount(result.total_count);
        })
        .catch((error) => {
          const errorMessage = error instanceof Error ? error.message : 'Unknown error';
          toast.error(`Search failed: ${errorMessage}`, {
            action: {
              label: 'Retry',
              onClick: () => setDebouncedSearch('')
            }
          });
        })
        .finally(() => {
          setLoading(false);
          setLoadingType(null);
        });
    }
  }, [debouncedSearch, currentPage, searchMode, macSourceId, mclSourceId, performCombinedSearch]);

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <div className="border-b bg-card">
        <div className="container mx-auto px-4 py-6">
          <div className="flex items-center gap-3 mb-2">
            <BookOpen className="h-8 w-8 text-primary" />
            <h1 className="text-3xl font-bold">Library v2</h1>
          </div>
          <p className="text-muted-foreground">
            Browse regulations by structure or search across both sources
          </p>
        </div>
      </div>

      <div className="container mx-auto px-4 py-8">
        {/* Tab Bar with Search - Horizontal Layout */}
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 mb-6 border-b pb-0">
          {/* Tabs on the left */}
          <ModeSelector 
            selectedMode={searchMode} 
            onChange={handleModeChange} 
          />
          
          {/* Search on the right */}
          <div className="md:w-96 pb-3 md:pb-0">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-muted-foreground h-4 w-4" />
              <Input
                placeholder={
                  searchMode === 'combined' 
                    ? "Search both sources..." 
                    : searchMode === 'mac'
                    ? "Search Admin Code..."
                    : "Search Compiled Laws..."
                }
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-10"
              />
            </div>
          </div>
        </div>
        
        {/* Content Area */}
        <div className="flex flex-col lg:flex-row gap-6">
          {/* Mobile Navigation Toggle */}
          {(searchMode === 'mac' || searchMode === 'mcl') && (
            <div className="lg:hidden">
              <Sheet open={mobileNavOpen} onOpenChange={setMobileNavOpen}>
                <SheetTrigger asChild>
                  <Button variant="outline" size="sm" className="w-full">
                    <Menu className="h-4 w-4 mr-2" />
                    Browse by Structure
                  </Button>
                </SheetTrigger>
                <SheetContent side="left" className="w-[300px] overflow-y-auto">
                  {searchMode === 'mac' && (
                    loading && loadingType === 'hierarchy' ? (
                      <div className="p-4">
                        <LoadingProgress
                          current={loadingProgress.current}
                          total={loadingProgress.total}
                          title="Loading MAC"
                        />
                      </div>
                    ) : (
                      <MACNavigation
                        hierarchy={macHierarchy}
                        selectedDepartment={selectedDepartment}
                        selectedBureau={selectedBureau}
                        onDepartmentChange={(dept) => {
                          setSelectedDepartment(dept);
                          setSelectedBureau('');
                        }}
                        onBureauChange={(bureau) => {
                          setSelectedBureau(bureau);
                          setMobileNavOpen(false);
                        }}
                      />
                    )
                  )}
                  
                  {searchMode === 'mcl' && (
                    loading && loadingType === 'hierarchy' ? (
                      <div className="p-4">
                        <LoadingProgress
                          current={loadingProgress.current}
                          total={loadingProgress.total}
                          title="Loading MCL"
                        />
                      </div>
                    ) : (
                      <MCLNavigation
                        hierarchy={mclHierarchy}
                        expandedChapters={expandedChapters}
                        expandedStatutes={expandedStatutes}
                        onChapterToggle={(id) => {
                          const next = new Set(expandedChapters);
                          next.has(id) ? next.delete(id) : next.add(id);
                          setExpandedChapters(next);
                        }}
                        onStatuteToggle={(id) => {
                          const next = new Set(expandedStatutes);
                          next.has(id) ? next.delete(id) : next.add(id);
                          setExpandedStatutes(next);
                        }}
                        onLoadDocuments={(docs, chapterName, statuteName) => {
                          setDocuments(docs);
                          setTotalCount(docs.length);
                          setCurrentPage(1);
                          setSelectedChapter(chapterName);
                          setSelectedStatute(statuteName);
                          setMobileNavOpen(false);
                        }}
                      />
                    )
                  )}
                </SheetContent>
              </Sheet>
            </div>
          )}
          
          {/* Desktop Navigation Panel (MAC/MCL modes only) */}
          {searchMode === 'mac' && (
            <div className="hidden lg:block">
              {loading && loadingType === 'hierarchy' ? (
                <LoadingProgress
                  current={loadingProgress.current}
                  total={loadingProgress.total}
                  title="Loading MAC"
                  onSkip={() => {
                    localStorage.setItem('library-preferred-mode', 'combined');
                    setSearchMode('combined');
                    setLoading(false);
                    setLoadingType(null);
                    setLoadingProgress({ current: 0, total: 0 });
                    toast.success('Switched to search mode - your preference has been saved!');
                  }}
                />
              ) : (
                <MACNavigation
                  hierarchy={macHierarchy}
                  selectedDepartment={selectedDepartment}
                  selectedBureau={selectedBureau}
                  onDepartmentChange={(dept) => {
                    setSelectedDepartment(dept);
                    setSelectedBureau('');
                  }}
                  onBureauChange={setSelectedBureau}
                />
              )}
            </div>
          )}
          
          {searchMode === 'mcl' && debouncedSearch && mclHierarchyLoaded && (
            <div className="hidden lg:block">
              <MCLNavigation
                hierarchy={mclHierarchy}
                expandedChapters={expandedChapters}
                expandedStatutes={expandedStatutes}
                onChapterToggle={(id) => {
                  const next = new Set(expandedChapters);
                  next.has(id) ? next.delete(id) : next.add(id);
                  setExpandedChapters(next);
                }}
                onStatuteToggle={(id) => {
                  const next = new Set(expandedStatutes);
                  next.has(id) ? next.delete(id) : next.add(id);
                  setExpandedStatutes(next);
                }}
                onLoadDocuments={(docs, chapterName, statuteName) => {
                  setDocuments(docs);
                  setTotalCount(docs.length);
                  setCurrentPage(1);
                  setSelectedChapter(chapterName);
                  setSelectedStatute(statuteName);
                }}
              />
            </div>
          )}
          
          {/* Results Area */}
          <div className="flex-1">
            {/* Breadcrumb (single-source modes) */}
            {searchMode === 'mac' && selectedDepartment && selectedBureau && !debouncedSearch && (
              <div className="mb-4 text-sm text-muted-foreground">
                <span className="font-medium">{selectedDepartment}</span>
                {' › '}
                <span className="font-medium">{selectedBureau}</span>
              </div>
            )}
            
            {searchMode === 'mcl' && !debouncedSearch && mclViewMode === 'sections' && selectedChapter && selectedStatute && (
              <div className="mb-4 text-sm text-muted-foreground">
                <span className="font-medium">{selectedChapter}</span>
                {' › '}
                <span className="font-medium">{selectedStatute}</span>
              </div>
            )}
            
            {loadingType === 'hierarchy' ? (
              <div className="text-center py-12">
                <Loader2 className="h-12 w-12 animate-spin mx-auto mb-4 text-primary" />
                <p className="text-lg font-medium">Building document hierarchy...</p>
                <p className="text-sm text-muted-foreground">This may take up to 10 seconds</p>
              </div>
            ) : loading ? (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {Array.from({ length: 6 }).map((_, i) => (
                  <Card key={i} className="p-6">
                    <Skeleton className="h-6 w-3/4 mb-3" />
                    <Skeleton className="h-4 w-full mb-2" />
                    <Skeleton className="h-4 w-5/6" />
                  </Card>
                ))}
              </div>
            ) : searchMode === 'combined' && debouncedSearch ? (
              <CombinedResults
                documents={documents}
                counts={combinedCounts}
                sourceFilter={sourceFilter}
                onSourceFilterChange={setSourceFilter}
                savedRegulations={savedRegulations}
                onSave={handleSave}
                searchQuery={debouncedSearch}
              />
            ) : searchMode === 'mac' && !debouncedSearch && documents.length > 0 ? (
              <MACDocumentTable
                documents={documents}
                savedRegulations={savedRegulations}
                onSave={handleSave}
                entriesPerPage={macEntriesPerPage}
                onEntriesChange={setMacEntriesPerPage}
              />
            ) : searchMode === 'mcl' && !debouncedSearch ? (
              // MCL Three-level hierarchy navigation
              mclViewMode === 'chapters' ? (
                <MCLChapterTable
                  chapters={mclHierarchy}
                  onChapterClick={(chapterId) => {
                    setSelectedChapter(chapterId);
                    setMclViewMode('statutes');
                  }}
                />
              ) : mclViewMode === 'statutes' ? (
                <MCLStatuteTable
                  chapter={mclHierarchy.find(c => c.id === selectedChapter)}
                  onStatuteClick={(statute) => {
                    setSelectedStatute(statute);
                    setMclViewMode('sections');
                    const chapter = mclHierarchy.find(c => c.id === selectedChapter);
                    if (chapter) {
                      const docs = chapter.statutes[statute] || [];
                      setDocuments(docs);
                      setTotalCount(docs.length);
                      setCurrentPage(1);
                    }
                  }}
                  onBack={() => {
                    setMclViewMode('chapters');
                    setSelectedChapter('');
                  }}
                />
              ) : (
                <MCLDocumentTable
                  documents={documents}
                  savedRegulations={savedRegulations}
                  onSave={handleSave}
                  entriesPerPage={mclEntriesPerPage}
                  onEntriesChange={setMclEntriesPerPage}
                />
              )
            ) : (
              <SearchResultsTable
                documents={documents}
                searchQuery={debouncedSearch}
                savedRegulations={savedRegulations}
                onSave={handleSave}
                mode={searchMode}
                hasSearch={debouncedSearch.length > 0}
              />
            )}
            
            {/* Pagination - hide for MAC/MCL table modes since they have their own controls */}
            {!loading && searchMode !== 'mac' && searchMode !== 'mcl' && totalCount > itemsPerPage && (
              <PaginationControls
                currentPage={currentPage}
                totalPages={Math.ceil(totalCount / itemsPerPage)}
                totalCount={totalCount}
                itemsPerPage={itemsPerPage}
                onPageChange={setCurrentPage}
              />
            )}
          </div>
        </div>
      </div>

      {/* Save to Folder Dialog */}
      <SaveToFolderDialog
        open={saveDialogOpen}
        onOpenChange={setSaveDialogOpen}
        regulationId={pendingRegulationId ?? ''}
        onSave={handleFolderSave}
      />
    </div>
  );
}
