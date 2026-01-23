import { useState, useEffect, useCallback } from "react";
import { useSearchParams } from "react-router-dom";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { Search, BookOpen, Menu, Loader2 } from "lucide-react";
import { 
  api, 
  MCL_SOURCE_ID, 
  MAC_SOURCE_ID,
  DropdownResponse,
  DropdownChapter,
  DropdownStatute,
  DropdownSection,
  DropdownDepartment,
  DropdownBureau,
  DropdownRule
} from "@/lib/api";
import { toast } from "sonner";
import { useSavedRegulations } from "@/contexts/SavedRegulationsContext";
import { useSavedFolders } from "@/contexts/SavedFoldersContext";
import { SaveToFolderDialog } from "@/components/SaveToFolderDialog";
import { ModeSelector, LibraryMode } from "@/components/library-v2/ModeSelector";
import { MACNavigation } from "@/components/library-v2/MACNavigation";
import { MCLNavigation } from "@/components/library-v2/MCLNavigation";
import { SearchResultsTable } from "@/components/library-v2/SearchResultsTable";
import { MACDocumentTable } from "@/components/library-v2/MACDocumentTable";
import { MCLDocumentTable } from "@/components/library-v2/MCLDocumentTable";
import { PaginationControls } from "@/components/library-v2/PaginationControls";
import { RecentlyViewedTab } from "@/components/library-v2/RecentlyViewedTab";

export default function LibraryV2Page() {
  // URL state management
  const [searchParams, setSearchParams] = useSearchParams();
  
  // Mode state - default to 'recent' for Recently Viewed
  const [searchMode, setSearchMode] = useState<LibraryMode>('recent');
  
  // Search & pagination
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [documents, setDocuments] = useState<any[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [loading, setLoading] = useState(false);
  const [dropdownLoading, setDropdownLoading] = useState(false);
  const itemsPerPage = 20;
  const [macEntriesPerPage, setMacEntriesPerPage] = useState(() => {
    const saved = localStorage.getItem('library-mac-entries-per-page');
    return saved ? parseInt(saved) : 20;
  });
  const [mclEntriesPerPage, setMclEntriesPerPage] = useState(() => {
    const saved = localStorage.getItem('library-mcl-entries-per-page');
    return saved ? parseInt(saved) : 25;
  });
  
  // MAC dropdown state
  const [macDepartments, setMacDepartments] = useState<DropdownDepartment[]>([]);
  const [macBureaus, setMacBureaus] = useState<DropdownBureau[]>([]);
  const [macRules, setMacRules] = useState<DropdownRule[]>([]);
  const [selectedDepartment, setSelectedDepartment] = useState<string>('');
  const [selectedBureau, setSelectedBureau] = useState<string>('');
  
  // MCL dropdown state
  const [mclChapters, setMclChapters] = useState<DropdownChapter[]>([]);
  const [mclStatutes, setMclStatutes] = useState<DropdownStatute[]>([]);
  const [mclSections, setMclSections] = useState<DropdownSection[]>([]);
  const [selectedChapter, setSelectedChapter] = useState<string>('');
  const [selectedStatute, setSelectedStatute] = useState<string>('');
  const [selectedSection, setSelectedSection] = useState<string>('');
  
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
  const transformDocument = useCallback((doc: any, source?: 'Code' | 'Law') => {
    const content = doc.content || doc;
    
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

    // Construct title like original MAC website: "Department - Bureau/Topic"
    let title = '';
    if (content.title && content.title !== 'undefined' && content.title.trim()) {
      title = content.title;
    } else if (content.department && content.bureau) {
      title = `${content.department} - ${content.bureau}`;
    } else if (content.department) {
      title = content.department;
    } else if (content.bureau) {
      title = content.bureau;
    } else if (content.start) {
      title = `Rule ${content.start}`;
    } else if (content.section_number) {
      title = `Section ${content.section_number}`;
    } else if (content.chapter) {
      title = `Chapter ${content.chapter}`;
    } else {
      title = 'Untitled Regulation';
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

    // Extract raw values from API
    const regulation_id = content.start || content.regulation_id || content.regulation_number || content.rule_number || '';
    const act_document = content.act_info?.act_document || '';
    const section_number = content.section_number || content.section || content.statute_number || '';
    const filed = content.last_updated || content.filed || content.scraped_at || '';
    const effective = content.effective || '';
    const searchScore = content.search_score ? ` (${content.search_score.toFixed(2)})` : '';

    // Extract MAC-specific fields for matching original website
    const rule_start = content.start || '';
    const rule_end = content.end || '';
    const admin_code_file = content.filename || content.admin_code_file || '';
    const last_updated = content.last_updated || content.scraped_at || '';
    
    // Construct PDF/HTML URLs based on filename or rule numbers
    // Pattern: https://www.legislature.mi.gov/documents/admincodeformat/{filename}
    let pdf_url = '';
    let html_url = '';
    if (admin_code_file || (rule_start && rule_end)) {
      const baseFilename = admin_code_file || `R ${rule_start} to R ${rule_end}`;
      // Note: These URLs may need adjustment based on actual Michigan legislature URL patterns
      pdf_url = `https://www.legislature.mi.gov/documents/admincodeformat/${encodeURIComponent(baseFilename)}.pdf`;
      html_url = `https://www.legislature.mi.gov/documents/admincodeformat/${encodeURIComponent(baseFilename)}.html`;
    }

    return {
      id: content._id || doc.id || Math.random().toString(),
      title,
      regulation_id,
      act_document,
      section_number,
      description,
      department,
      division,
      filed,
      effective,
      status: content.is_repealed ? 'Under Review' as const : 'Active' as const,
      source,
      // New MAC fields
      rule_start,
      rule_end,
      admin_code_file,
      pdf_url,
      html_url,
      last_updated
    };
  }, []);
  
  // Fetch MAC dropdown options
  const fetchMACDropdownOptions = useCallback(async (department?: string, bureau?: string) => {
    setDropdownLoading(true);
    try {
      const response = await api.getDropdownOptions(MAC_SOURCE_ID, { department, bureau });
      setMacDepartments(response.departments);
      if (department) {
        setMacBureaus(response.bureaus);
      }
      if (department && bureau) {
        setMacRules(response.rules);
      }
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      toast.error(`Failed to load dropdown options: ${errorMessage}`);
    } finally {
      setDropdownLoading(false);
    }
  }, []);
  
  // Fetch MCL dropdown options
  const fetchMCLDropdownOptions = useCallback(async (chapter?: string, statute?: string) => {
    setDropdownLoading(true);
    try {
      const response = await api.getDropdownOptions(MCL_SOURCE_ID, { chapter, statute });
      setMclChapters(response.chapters);
      if (chapter) {
        setMclStatutes(response.statutes);
      }
      if (chapter && statute) {
        setMclSections(response.sections);
      }
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      toast.error(`Failed to load dropdown options: ${errorMessage}`);
    } finally {
      setDropdownLoading(false);
    }
  }, []);
  
  // Fetch filtered documents for MAC
  const fetchMACDocuments = useCallback(async (department?: string, bureau?: string, page: number = 1, pageSize: number = 20) => {
    if (!department) {
      setDocuments([]);
      setTotalCount(0);
      setTotalPages(0);
      return;
    }
    
    setLoading(true);
    try {
      const response = await api.getFilteredDocuments(MAC_SOURCE_ID, {
        departments: [department],
        bureaus: bureau ? [bureau] : undefined,
        page,
        page_size: pageSize
      });
      
      const transformedDocs = response.documents.map(doc => transformDocument(doc, 'Code'));
      setDocuments(transformedDocs);
      setTotalCount(response.total_count);
      setTotalPages(response.total_pages);
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      toast.error(`Failed to load documents: ${errorMessage}`);
      setDocuments([]);
    } finally {
      setLoading(false);
    }
  }, [transformDocument]);

  // Fetch filtered documents for MCL
  const fetchMCLDocuments = useCallback(async (chapter?: string, statute?: string, section?: string, page: number = 1, pageSize: number = 25) => {
    if (!chapter) {
      setDocuments([]);
      setTotalCount(0);
      setTotalPages(0);
      return;
    }
    
    setLoading(true);
    try {
      const response = await api.getFilteredDocuments(MCL_SOURCE_ID, {
        chapters: [chapter],
        statutes: statute ? [statute] : undefined,
        sections: section ? [section] : undefined,
        page,
        page_size: pageSize
      });
      
      const transformedDocs = response.documents.map(doc => transformDocument(doc, 'Law'));
      setDocuments(transformedDocs);
      setTotalCount(response.total_count);
      setTotalPages(response.total_pages);
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      toast.error(`Failed to load documents: ${errorMessage}`);
      setDocuments([]);
    } finally {
      setLoading(false);
    }
  }, [transformDocument]);
  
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
  const handleModeChange = useCallback((newMode: LibraryMode) => {
    setSearchMode(newMode);
    setSearchQuery('');
    setDebouncedSearch('');
    setDocuments([]);
    setTotalCount(0);
    setTotalPages(0);
    setCurrentPage(1);
    // Reset MAC state
    setSelectedDepartment('');
    setSelectedBureau('');
    setMacBureaus([]);
    setMacRules([]);
    // Reset MCL state
    setSelectedChapter('');
    setSelectedStatute('');
    setSelectedSection('');
    setMclStatutes([]);
    setMclSections([]);
  }, []);
  
  // MAC department change handler
  const handleMACDepartmentChange = useCallback((department: string) => {
    setSelectedDepartment(department);
    setSelectedBureau('');
    setMacBureaus([]);
    setMacRules([]);
    setDocuments([]);
    setTotalCount(0);
    setCurrentPage(1);
    
    if (department) {
      fetchMACDropdownOptions(department);
      fetchMACDocuments(department, undefined, 1, macEntriesPerPage);
    }
  }, [fetchMACDropdownOptions, fetchMACDocuments, macEntriesPerPage]);

  // MAC bureau change handler
  const handleMACBureauChange = useCallback((bureau: string) => {
    setSelectedBureau(bureau);
    setMacRules([]);
    setCurrentPage(1);
    
    if (selectedDepartment) {
      if (bureau) {
        fetchMACDropdownOptions(selectedDepartment, bureau);
      }
      fetchMACDocuments(selectedDepartment, bureau, 1, macEntriesPerPage);
    }
  }, [selectedDepartment, fetchMACDropdownOptions, fetchMACDocuments, macEntriesPerPage]);
  
  // MCL chapter change handler
  const handleMCLChapterChange = useCallback((chapterId: string) => {
    setSelectedChapter(chapterId);
    setSelectedStatute('');
    setSelectedSection('');
    setMclStatutes([]);
    setMclSections([]);
    setDocuments([]);
    setTotalCount(0);
    setCurrentPage(1);
    
    if (chapterId) {
      fetchMCLDropdownOptions(chapterId);
      fetchMCLDocuments(chapterId, undefined, undefined, 1, mclEntriesPerPage);
    }
  }, [fetchMCLDropdownOptions, fetchMCLDocuments, mclEntriesPerPage]);

  // MCL statute change handler
  const handleMCLStatuteChange = useCallback((statute: string) => {
    setSelectedStatute(statute);
    setSelectedSection('');
    setMclSections([]);
    setCurrentPage(1);
    
    if (selectedChapter) {
      if (statute) {
        fetchMCLDropdownOptions(selectedChapter, statute);
      }
      fetchMCLDocuments(selectedChapter, statute, undefined, 1, mclEntriesPerPage);
    }
  }, [selectedChapter, fetchMCLDropdownOptions, fetchMCLDocuments, mclEntriesPerPage]);

  // MCL section change handler  
  const handleMCLSectionChange = useCallback((section: string) => {
    setSelectedSection(section);
      setCurrentPage(1);
    
    if (selectedChapter) {
      fetchMCLDocuments(selectedChapter, selectedStatute, section, 1, mclEntriesPerPage);
    }
  }, [selectedChapter, selectedStatute, fetchMCLDocuments, mclEntriesPerPage]);
  
  // Load state from URL on mount
  useEffect(() => {
    const mode = searchParams.get('mode') as LibraryMode || 'recent';
    const query = searchParams.get('q') || '';
    const page = parseInt(searchParams.get('page') || '1');
    
    // Check user preference for search mode - default to 'recent' if no preference
    const preferredMode = localStorage.getItem('library-preferred-mode') as LibraryMode | null;
    
    // Use URL mode if specified, otherwise use preference, otherwise default to 'recent'
    const urlMode = searchParams.get('mode');
    if (urlMode) {
      setSearchMode(urlMode as LibraryMode);
    } else if (preferredMode) {
      setSearchMode(preferredMode);
    } else {
      setSearchMode('recent');
    }
    setSearchQuery(query);
    setCurrentPage(page);
  }, []);
  
  // Update URL when state changes
  useEffect(() => {
    const params: Record<string, string> = { mode: searchMode };
    
    if (searchQuery) params.q = searchQuery;
    if (currentPage > 1) params.page = currentPage.toString();
    
    if (searchMode === 'mac') {
      if (selectedDepartment) params.dept = selectedDepartment;
      if (selectedBureau) params.bureau = selectedBureau;
    } else if (searchMode === 'mcl') {
      if (selectedChapter) params.chapter = selectedChapter;
      if (selectedStatute) params.statute = selectedStatute;
    }
    
    setSearchParams(params, { replace: true });
  }, [searchMode, searchQuery, currentPage, selectedDepartment, selectedBureau, selectedChapter, selectedStatute, setSearchParams]);
  
  // Load initial dropdown options when mode changes
  useEffect(() => {
    if (searchMode === 'mac' && macDepartments.length === 0) {
      fetchMACDropdownOptions();
    } else if (searchMode === 'mcl' && mclChapters.length === 0) {
      fetchMCLDropdownOptions();
    }
  }, [searchMode, macDepartments.length, mclChapters.length, fetchMACDropdownOptions, fetchMCLDropdownOptions]);
  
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
    if (debouncedSearch.length >= 3) {
      const sourceId = searchMode === 'mac' ? MAC_SOURCE_ID : MCL_SOURCE_ID;
      const sourceType = searchMode === 'mac' ? 'Code' : 'Law';
      
      setLoading(true);
      api.searchSourceDocuments(sourceId, debouncedSearch, currentPage, itemsPerPage)
        .then(result => {
          setDocuments(result.documents.map((d: any) => transformDocument(d, sourceType as 'Code' | 'Law')));
          setTotalCount(result.total_count);
          setTotalPages(Math.ceil(result.total_count / itemsPerPage));
        })
        .catch((error) => {
          const errorMessage = error instanceof Error ? error.message : 'Unknown error';
          toast.error(`Search failed: ${errorMessage}`);
          setDocuments([]);
        })
        .finally(() => {
          setLoading(false);
        });
    } else if (debouncedSearch.length === 0) {
      // When search is cleared, refetch documents based on current selection
      if (searchMode === 'mac' && selectedDepartment) {
        fetchMACDocuments(selectedDepartment, selectedBureau || undefined, currentPage, macEntriesPerPage);
      } else if (searchMode === 'mcl' && selectedChapter) {
        fetchMCLDocuments(selectedChapter, selectedStatute || undefined, selectedSection || undefined, currentPage, mclEntriesPerPage);
      }
    }
  }, [debouncedSearch, currentPage, searchMode, transformDocument, fetchMACDocuments, fetchMCLDocuments, selectedDepartment, selectedBureau, selectedChapter, selectedStatute, selectedSection, macEntriesPerPage, mclEntriesPerPage]);

  // Handle page change
  const handlePageChange = useCallback((page: number) => {
    setCurrentPage(page);
    if (debouncedSearch.length >= 3) {
      // Search pagination is handled by the search effect
      return;
    }
    if (searchMode === 'mac' && selectedDepartment) {
      fetchMACDocuments(selectedDepartment, selectedBureau || undefined, page, macEntriesPerPage);
    } else if (searchMode === 'mcl' && selectedChapter) {
      fetchMCLDocuments(selectedChapter, selectedStatute || undefined, selectedSection || undefined, page, mclEntriesPerPage);
    }
  }, [searchMode, selectedDepartment, selectedBureau, selectedChapter, selectedStatute, selectedSection, debouncedSearch, fetchMACDocuments, fetchMCLDocuments, macEntriesPerPage, mclEntriesPerPage]);

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <div className="border-b bg-card">
        <div className="container mx-auto px-4 pt-6">
          <div className="flex items-center gap-3 mb-2">
            <BookOpen className="h-8 w-8 text-primary" />
            <h1 className="text-3xl font-bold">Library v2</h1>
          </div>
          <p className="text-muted-foreground mb-6">
            Browse regulations by structure or search across both sources
          </p>
          
          {/* Tab Bar with Search - Horizontal Layout */}
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 border-b pb-0">
            {/* Tabs on the left */}
            <ModeSelector 
              selectedMode={searchMode} 
              onChange={handleModeChange} 
            />
            
            {/* Search on the right - hide on recent mode */}
            {searchMode !== 'recent' && (
              <div className="md:w-96 pb-3 md:pb-0">
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-muted-foreground h-4 w-4" />
                  <Input
                    placeholder={
                      searchMode === 'mac'
                        ? "Search Admin Code..."
                        : "Search Compiled Laws..."
                    }
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="pl-10"
                  />
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="container mx-auto px-4 py-8">
        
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
                      <MACNavigation
                      departments={macDepartments}
                      bureaus={macBureaus}
                        selectedDepartment={selectedDepartment}
                        selectedBureau={selectedBureau}
                        onDepartmentChange={(dept) => {
                        handleMACDepartmentChange(dept);
                        }}
                        onBureauChange={(bureau) => {
                        handleMACBureauChange(bureau);
                          setMobileNavOpen(false);
                        }}
                      isLoading={dropdownLoading}
                      documentCount={totalCount}
                      />
                  )}
                  
                  {searchMode === 'mcl' && (
                      <MCLNavigation
                      chapters={mclChapters}
                      statutes={mclStatutes}
                      sections={mclSections}
                        selectedChapter={selectedChapter}
                        selectedStatute={selectedStatute}
                      selectedSection={selectedSection}
                        onChapterChange={(chapterId) => {
                          handleMCLChapterChange(chapterId);
                      }}
                      onStatuteChange={(statute) => {
                        handleMCLStatuteChange(statute);
                          setMobileNavOpen(false);
                        }}
                      onSectionChange={(section) => {
                        handleMCLSectionChange(section);
                          setMobileNavOpen(false);
                        }}
                      isLoading={dropdownLoading}
                      documentCount={totalCount}
                      />
                  )}
                </SheetContent>
              </Sheet>
            </div>
          )}
          
          {/* Desktop Navigation Panel (MAC/MCL modes only) */}
          {searchMode === 'mac' && (
            <div className="hidden lg:block">
                <MACNavigation
                departments={macDepartments}
                bureaus={macBureaus}
                  selectedDepartment={selectedDepartment}
                  selectedBureau={selectedBureau}
                onDepartmentChange={handleMACDepartmentChange}
                onBureauChange={handleMACBureauChange}
                isLoading={dropdownLoading}
                documentCount={totalCount}
              />
            </div>
          )}
          
          {searchMode === 'mcl' && !debouncedSearch && (
            <div className="hidden lg:block">
              <MCLNavigation
                chapters={mclChapters}
                statutes={mclStatutes}
                sections={mclSections}
                selectedChapter={selectedChapter}
                selectedStatute={selectedStatute}
                selectedSection={selectedSection}
                onChapterChange={handleMCLChapterChange}
                onStatuteChange={handleMCLStatuteChange}
                onSectionChange={handleMCLSectionChange}
                isLoading={dropdownLoading}
                documentCount={totalCount}
              />
            </div>
          )}
          
          {/* Results Area */}
          <div className="flex-1">
            {/* Breadcrumb (single-source modes) */}
            {searchMode === 'mac' && selectedDepartment && !debouncedSearch && (
              <div className="mb-4 text-sm text-muted-foreground">
                <span className="font-medium">{selectedDepartment}</span>
                {selectedBureau && (
                  <>
                {' › '}
                <span className="font-medium">{selectedBureau}</span>
                  </>
                )}
                {totalCount > 0 && (
                  <span className="ml-2 text-xs">({totalCount} documents)</span>
                )}
              </div>
            )}
            
            {searchMode === 'mcl' && !debouncedSearch && selectedChapter && (
              <div className="mb-4 text-sm text-muted-foreground">
                <span className="font-medium">
                  {mclChapters.find(c => c.chapter === selectedChapter)?.description || `Chapter ${selectedChapter}`}
                </span>
                {selectedStatute && (
                  <>
                {' › '}
                <span className="font-medium">{selectedStatute}</span>
                  </>
                )}
                {selectedSection && (
                  <>
                    {' › '}
                    <span className="font-medium">{selectedSection}</span>
                  </>
                )}
                {totalCount > 0 && (
                  <span className="ml-2 text-xs">({totalCount} documents)</span>
                )}
              </div>
            )}
            
            {/* Recently Viewed Mode */}
            {searchMode === 'recent' ? (
              <RecentlyViewedTab onBrowseClick={handleModeChange} />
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
            ) : debouncedSearch.length >= 3 ? (
              <>
                <SearchResultsTable
                  documents={documents}
                  searchQuery={debouncedSearch}
                  savedRegulations={savedRegulations}
                  onSave={handleSave}
                  mode={searchMode}
                  hasSearch={true}
                />
                {totalPages > 1 && (
                  <PaginationControls
                    currentPage={currentPage}
                    totalPages={totalPages}
                    totalCount={totalCount}
                    itemsPerPage={itemsPerPage}
                    onPageChange={handlePageChange}
                  />
                )}
              </>
            ) : searchMode === 'mac' && selectedDepartment && documents.length > 0 ? (
              <>
              <MACDocumentTable
                documents={documents}
                savedRegulations={savedRegulations}
                onSave={handleSave}
                entriesPerPage={macEntriesPerPage}
                onEntriesChange={setMacEntriesPerPage}
              />
                {totalPages > 1 && (
                  <PaginationControls
                    currentPage={currentPage}
                    totalPages={totalPages}
                    totalCount={totalCount}
                    itemsPerPage={macEntriesPerPage}
                    onPageChange={handlePageChange}
                  />
                )}
              </>
            ) : searchMode === 'mac' && !selectedDepartment ? (
              <Card className="p-8 text-center">
                <BookOpen className="h-12 w-12 mx-auto mb-4 text-muted-foreground" />
                <h3 className="text-lg font-semibold mb-2">Browse Michigan Administrative Code</h3>
                <p className="text-muted-foreground">Select a department to view documents</p>
              </Card>
            ) : searchMode === 'mcl' && selectedChapter && documents.length > 0 ? (
              <>
              <MCLDocumentTable
                documents={documents}
                savedRegulations={savedRegulations}
                onSave={handleSave}
                entriesPerPage={mclEntriesPerPage}
                onEntriesChange={setMclEntriesPerPage}
              />
                {totalPages > 1 && (
                  <PaginationControls
                    currentPage={currentPage}
                    totalPages={totalPages}
                    totalCount={totalCount}
                    itemsPerPage={mclEntriesPerPage}
                    onPageChange={handlePageChange}
                  />
                )}
              </>
            ) : searchMode === 'mcl' && !selectedChapter ? (
              <Card className="p-8 text-center">
                <BookOpen className="h-12 w-12 mx-auto mb-4 text-muted-foreground" />
                <h3 className="text-lg font-semibold mb-2">Browse Michigan Compiled Laws</h3>
                <p className="text-muted-foreground">Select a chapter to view documents</p>
              </Card>
            ) : documents.length === 0 && (selectedDepartment || selectedChapter) ? (
              <Card className="p-8 text-center">
                <p className="text-muted-foreground">No documents found for the selected filters</p>
              </Card>
            ) : null}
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
