import { useState, useEffect } from "react";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Search, BookOpen } from "lucide-react";
import { api } from "@/lib/api";
import { toast } from "sonner";
import { useSavedRegulations } from "@/contexts/SavedRegulationsContext";
import { formatLocalDate } from "@/utils/dateUtils";
import { ModeSelector } from "@/components/library-v2/ModeSelector";
import { MACNavigation } from "@/components/library-v2/MACNavigation";
import { MCLNavigation } from "@/components/library-v2/MCLNavigation";
import { CombinedResults } from "@/components/library-v2/CombinedResults";
import { DocumentGrid } from "@/components/library-v2/DocumentGrid";
import { PaginationControls } from "@/components/library-v2/PaginationControls";

export default function LibraryV2Page() {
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
  const itemsPerPage = 12;
  
  // Combined mode state
  const [sourceFilter, setSourceFilter] = useState<'both' | 'code' | 'law'>('both');
  const [combinedCounts, setCombinedCounts] = useState({ code: 0, law: 0 });
  
  // MAC hierarchy state
  const [macHierarchy, setMacHierarchy] = useState<Record<string, Record<string, any[]>>>({});
  const [selectedDepartment, setSelectedDepartment] = useState<string>('');
  const [selectedBureau, setSelectedBureau] = useState<string>('');
  
  // MCL hierarchy state
  const [mclHierarchy, setMclHierarchy] = useState<any[]>([]);
  const [expandedChapters, setExpandedChapters] = useState<Set<string>>(new Set());
  const [expandedStatutes, setExpandedStatutes] = useState<Set<string>>(new Set());
  
  // Saved regulations
  const { savedRegulations, toggleSavedRegulation } = useSavedRegulations();
  
  // Transform document helper
  const transformDocument = (doc: any, source?: 'Code' | 'Law') => {
    const content = doc.content || {};
    
    let description = 'Regulatory content';
    if (typeof content.content === 'string') {
      const cleanContent = content.content.replace(/\s+/g, ' ').trim();
      description = cleanContent.length > 200 ? cleanContent.substring(0, 200) + '...' : cleanContent;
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

    const filed = content.scraped_at ? formatLocalDate(content.scraped_at) : 'N/A';
    const searchScore = content.search_score ? ` (${content.search_score.toFixed(2)})` : '';

    return {
      id: content._id || doc.id || Math.random().toString(),
      title: title + searchScore,
      description,
      department,
      division,
      filed,
      status: content.is_repealed ? 'Under Review' as const : 'Active' as const,
      source
    };
  };
  
  // Build MAC hierarchy
  const buildMACHierarchy = (documents: any[]) => {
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
  };
  
  // Build MCL hierarchy
  const buildMCLHierarchy = (documents: any[]) => {
    const chapters: Record<string, any> = {};
    
    documents.forEach(doc => {
      const content = doc.content || {};
      const chapterNum = content.chapter?.match(/\d+/)?.[0] || '0';
      const statute = content.act_info?.act_description || 'Unknown Statute';
      
      if (!chapters[chapterNum]) {
        chapters[chapterNum] = {
          id: chapterNum,
          name: content.chapter || `Chapter ${chapterNum}`,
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
  };
  
  // Combined search logic
  const performCombinedSearch = async (query: string, page: number) => {
    if (!macSourceId || !mclSourceId) return;
    
    setLoading(true);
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
      toast.error('Search failed');
    } finally {
      setLoading(false);
    }
  };
  
  // Mode switching handler
  const handleModeChange = (newMode: 'combined' | 'mac' | 'mcl') => {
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
    setSourceFilter('both');
  };
  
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
        try {
          const result = await api.getSourceDocuments(macSourceId, 1, 10000);
          const hierarchy = buildMACHierarchy(result.documents);
          setMacHierarchy(hierarchy);
        } catch (error) {
          toast.error('Failed to load MAC hierarchy');
        } finally {
          setLoading(false);
        }
      };
      loadMACHierarchy();
    }
  }, [searchMode, macSourceId, macHierarchy]);
  
  // MCL mode: Load hierarchy on first access
  useEffect(() => {
    if (searchMode === 'mcl' && mclSourceId && mclHierarchy.length === 0) {
      const loadMCLHierarchy = async () => {
        setLoading(true);
        try {
          const result = await api.getSourceDocuments(mclSourceId, 1, 10000);
          const hierarchy = buildMCLHierarchy(result.documents);
          setMclHierarchy(hierarchy);
        } catch (error) {
          toast.error('Failed to load MCL hierarchy');
        } finally {
          setLoading(false);
        }
      };
      loadMCLHierarchy();
    }
  }, [searchMode, mclSourceId, mclHierarchy]);
  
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
      api.searchSourceDocuments(macSourceId, debouncedSearch, currentPage, itemsPerPage)
        .then(result => {
          setDocuments(result.documents.map(d => transformDocument(d, 'Code')));
          setTotalCount(result.total_count);
        })
        .catch(() => toast.error('Search failed'))
        .finally(() => setLoading(false));
    } else if (searchMode === 'mcl' && debouncedSearch.length >= 3 && mclSourceId) {
      setLoading(true);
      api.searchSourceDocuments(mclSourceId, debouncedSearch, currentPage, itemsPerPage)
        .then(result => {
          setDocuments(result.documents.map(d => transformDocument(d, 'Law')));
          setTotalCount(result.total_count);
        })
        .catch(() => toast.error('Search failed'))
        .finally(() => setLoading(false));
    }
  }, [debouncedSearch, currentPage, searchMode, macSourceId, mclSourceId]);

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
        {/* Mode Selector */}
        <ModeSelector 
          selectedMode={searchMode} 
          onChange={handleModeChange} 
        />
        
        {/* Search Bar */}
        <div className="mb-6">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-muted-foreground h-4 w-4" />
            <Input
              placeholder={
                searchMode === 'combined' 
                  ? "Search both Code and Law..." 
                  : searchMode === 'mac'
                  ? "Search Administrative Code..."
                  : "Search Compiled Laws..."
              }
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-10"
            />
          </div>
        </div>
        
        {/* Content Area */}
        <div className="flex flex-col lg:flex-row gap-6">
          {/* Navigation Panel (MAC/MCL modes only) */}
          {searchMode === 'mac' && !debouncedSearch && (
            <MACNavigation
              hierarchy={macHierarchy}
              selectedDepartment={selectedDepartment}
              selectedBureau={selectedBureau}
              onDepartmentChange={setSelectedDepartment}
              onBureauChange={setSelectedBureau}
            />
          )}
          
          {searchMode === 'mcl' && !debouncedSearch && (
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
              onLoadDocuments={(docs) => {
                setDocuments(docs);
                setTotalCount(docs.length);
                setCurrentPage(1);
              }}
            />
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
            
            {loading ? (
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
                onSave={toggleSavedRegulation}
              />
            ) : (
              <DocumentGrid
                documents={documents}
                showSourceBadge={false}
                showBreadcrumb={true}
                savedRegulations={savedRegulations}
                onSave={toggleSavedRegulation}
              />
            )}
            
            {/* Pagination */}
            {!loading && totalCount > itemsPerPage && (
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
    </div>
  );
}
