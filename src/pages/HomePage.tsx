import { useState, useEffect, useCallback } from "react";
import { useSearchParams } from "react-router-dom";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Search } from "lucide-react";
import { Tabs, TabsList, TabsTrigger } from "../components/ui/tabs";
import { useSavedRegulations } from "../contexts/SavedRegulationsContext";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../components/ui/select";
import { toast } from "sonner";
import { api, MAC_SOURCE_ID, MCL_SOURCE_ID, DropdownDepartment, DropdownBureau, DropdownChapter, DropdownStatute, DropdownSection } from "../lib/api";
import { formatLocalDate } from "../utils/dateUtils";
import { FeedDocumentTable } from "../components/FeedDocumentTable";
import { useDocumentTabs, type OpenReaderDocument } from "../components/feed/useDocumentTabs";
import { DocumentTabs } from "../components/feed/DocumentTabs";
import { DocumentViewerPanel } from "../components/feed/DocumentViewerPanel";
import { MACNavigation } from "../components/library-v2/MACNavigation";
import { MCLNavigation } from "../components/library-v2/MCLNavigation";
import { ModeSelector, LibraryMode } from "../components/library-v2/ModeSelector";
import { RecentlyViewedTab } from "../components/library-v2/RecentlyViewedTab";
import { SaveToProjectDialog, type SaveTarget } from "../components/feed/SaveToProjectDialog";

export default function HomePage() {
  const [searchParams] = useSearchParams();
  const [search, setSearch] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [activeTab, setActiveTab] = useState("all");
  const { savedRegulations } = useSavedRegulations();
  const [regulations, setRegulations] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [sources, setSources] = useState<any[]>([]);
  const [selectedSource, setSelectedSource] = useState<string>("");
  const [totalCount, setTotalCount] = useState<number>(0);
  const [isSearching, setIsSearching] = useState(false);
  
  // Library mode state (Recently Viewed, Admin Code, Compiled Laws)
  const [libraryMode, setLibraryMode] = useState<LibraryMode>('recent');
  
  // Document tabs state
  const { openTabs, activeTabId, openTab, stepTab, closeTab, closeAllTabs, setActiveTab: setActiveDocTab, readerScroll } = useDocumentTabs();
  
  // MAC Navigation state
  const [macDepartments, setMacDepartments] = useState<DropdownDepartment[]>([]);
  const [macBureaus, setMacBureaus] = useState<DropdownBureau[]>([]);
  const [selectedDepartment, setSelectedDepartment] = useState<string>('');
  const [selectedBureau, setSelectedBureau] = useState<string>('');
  const [dropdownLoading, setDropdownLoading] = useState(false);
  
  // MCL Navigation state
  const [mclChapters, setMclChapters] = useState<DropdownChapter[]>([]);
  const [mclStatutes, setMclStatutes] = useState<DropdownStatute[]>([]);
  const [mclSections, setMclSections] = useState<DropdownSection[]>([]);
  const [selectedChapter, setSelectedChapter] = useState<string>('');
  const [selectedStatute, setSelectedStatute] = useState<string>('');
  const [selectedSection, setSelectedSection] = useState<string>('');
  const [bulkSaveTarget, setBulkSaveTarget] = useState<SaveTarget | null>(null);
  const [bulkSaveDialogOpen, setBulkSaveDialogOpen] = useState(false);
  
  const itemsPerPage = 10;
  const isMACSource = libraryMode === 'mac' || selectedSource === MAC_SOURCE_ID;
  const isMCLSource = libraryMode === 'mcl' || selectedSource === MCL_SOURCE_ID;

  // Fetch sources on component mount
  useEffect(() => {
    const fetchSources = async () => {
      try {
        const sources = await api.getSources();
        setSources(sources);
        
        // Set default source (first one), unless a deep link already picked one
        if (sources.length > 0) {
          setSelectedSource(prev => prev || sources[0].id);
        }
      } catch (error) {
        console.error('Error fetching sources:', error);
        toast.error('Failed to load sources');
      }
    };

    fetchSources();
  }, []);

  // Apply deep-link params on mount (?mode=mcl&chapter=750&statute=Act%20328%20of%201931),
  // used by AI citation links for bulk-saved chapters/Public Acts
  useEffect(() => {
    if (searchParams.get('mode') !== 'mcl') return;
    setLibraryMode('mcl');
    setSelectedSource(MCL_SOURCE_ID);
    const chapter = searchParams.get('chapter');
    const statute = searchParams.get('statute');
    if (chapter) {
      setSelectedChapter(chapter);
      if (statute) setSelectedStatute(statute);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Fetch MAC dropdown options when MAC source is selected
  useEffect(() => {
    if (!isMACSource) {
      // Reset MAC state when switching away from MAC source
      setMacDepartments([]);
      setMacBureaus([]);
      setSelectedDepartment('');
      setSelectedBureau('');
      return;
    }

    const fetchMACDropdownOptions = async () => {
      setDropdownLoading(true);
      try {
        const response = await api.getDropdownOptions(MAC_SOURCE_ID);
        setMacDepartments(response.departments || []);
      } catch (error) {
        console.error('Error fetching MAC dropdown options:', error);
        toast.error('Failed to load department options');
      } finally {
        setDropdownLoading(false);
      }
    };

    fetchMACDropdownOptions();
  }, [isMACSource]);

  // Fetch bureaus when department changes
  useEffect(() => {
    if (!isMACSource || !selectedDepartment) {
      setMacBureaus([]);
      return;
    }

    const fetchBureaus = async () => {
      try {
        const response = await api.getDropdownOptions(MAC_SOURCE_ID, { department: selectedDepartment });
        setMacBureaus(response.bureaus || []);
      } catch (error) {
        console.error('Error fetching bureaus:', error);
      }
    };

    fetchBureaus();
  }, [isMACSource, selectedDepartment]);

  // Fetch MCL dropdown options when MCL source is selected
  useEffect(() => {
    if (!isMCLSource) {
      // Reset MCL state when switching away from MCL source
      setMclChapters([]);
      setMclStatutes([]);
      setMclSections([]);
      setSelectedChapter('');
      setSelectedStatute('');
      setSelectedSection('');
      return;
    }

    const fetchMCLDropdownOptions = async () => {
      setDropdownLoading(true);
      try {
        const response = await api.getDropdownOptions(MCL_SOURCE_ID);
        setMclChapters(response.chapters || []);
      } catch (error) {
        console.error('Error fetching MCL dropdown options:', error);
        toast.error('Failed to load chapter options');
      } finally {
        setDropdownLoading(false);
      }
    };

    fetchMCLDropdownOptions();
  }, [isMCLSource]);

  // Fetch statutes when chapter changes
  useEffect(() => {
    if (!isMCLSource || !selectedChapter) {
      setMclStatutes([]);
      setMclSections([]);
      return;
    }

    const fetchStatutes = async () => {
      try {
        const response = await api.getDropdownOptions(MCL_SOURCE_ID, { chapter: selectedChapter });
        setMclStatutes(response.statutes || []);
      } catch (error) {
        console.error('Error fetching statutes:', error);
      }
    };

    fetchStatutes();
  }, [isMCLSource, selectedChapter]);

  // Fetch sections when statute changes
  useEffect(() => {
    if (!isMCLSource || !selectedChapter || !selectedStatute) {
      setMclSections([]);
      return;
    }

    const fetchSections = async () => {
      try {
        const response = await api.getDropdownOptions(MCL_SOURCE_ID, { chapter: selectedChapter, statute: selectedStatute });
        setMclSections(response.sections || []);
      } catch (error) {
        console.error('Error fetching sections:', error);
      }
    };

    fetchSections();
  }, [isMCLSource, selectedChapter, selectedStatute]);

  // Handle search with debounce
  useEffect(() => {
    const timeoutId = setTimeout(() => {
      setSearchQuery(search);
      setCurrentPage(1); // Reset to page 1 when search changes
    }, 500); // 500ms debounce

    return () => clearTimeout(timeoutId);
  }, [search]);

  // Fetch regulations when selected source or search query changes
  useEffect(() => {
    if (!selectedSource) return;

    const fetchRegulations = async () => {
      try {
        setLoading(true);
        
        let documentsData;
        const sourceInfo = sources.find(s => s.id === selectedSource);
        
        if (searchQuery) {
          // Use search endpoint when there's a search query
          setIsSearching(true);
          documentsData = await api.searchSourceDocuments(selectedSource, searchQuery, currentPage, itemsPerPage);
        } else if (isMACSource && selectedDepartment) {
          // Use filtered documents API when MAC source with department filter
          setIsSearching(false);
          documentsData = await api.getFilteredDocuments(MAC_SOURCE_ID, {
            departments: [selectedDepartment],
            bureaus: selectedBureau ? [selectedBureau] : undefined,
            page: currentPage,
            page_size: itemsPerPage
          });
        } else if (isMCLSource && selectedChapter) {
          // Use filtered documents API when MCL source with chapter filter
          setIsSearching(false);
          documentsData = await api.getFilteredDocuments(MCL_SOURCE_ID, {
            chapters: [selectedChapter],
            statutes: selectedStatute ? [selectedStatute] : undefined,
            sections: selectedSection ? [selectedSection] : undefined,
            page: currentPage,
            page_size: itemsPerPage
          });
        } else {
          // Use regular documents endpoint when no search or filters
          setIsSearching(false);
          documentsData = await api.getSourceDocuments(selectedSource, currentPage, itemsPerPage);
        }
        
        // Update total count from API response
        setTotalCount(documentsData.total_count || 0);
        
        if (documentsData && documentsData.documents && Array.isArray(documentsData.documents)) {
          // Transform each document to match our Regulation interface
          const sourceRegulations = documentsData.documents.map((doc: any) => {
            // Access the nested content object
            const content = doc.content || {};
            
            // Safely extract and clean description from content.content
            let description = 'Regulatory content';
            if (typeof content.content === 'string') {
              // Clean up the content and truncate
              const cleanContent = content.content.replace(/\s+/g, ' ').trim();
              description = cleanContent.length > 200 ? cleanContent.substring(0, 200) + '...' : cleanContent;
            }

            // Create a better title (prefer explicit title, else construct from department + bureau)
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

            // Better department/classification handling
            let department = sourceInfo?.name || 'Unknown Source';
            if (content.bureau && content.bureau !== 'undefined') {
              department = content.bureau;
            } else if (content.department && content.department !== 'undefined') {
              department = content.department;
            } else if (content.classification && content.classification !== 'undefined') {
              department = content.classification.charAt(0).toUpperCase() + content.classification.slice(1);
            }

            // Better division/chapter handling using act_info
            let division = 'Regulatory Affairs';
            if (content.act_info?.act_description) {
              division = content.act_info.act_description;
            } else if (content.chapter) {
              division = `Chapter ${content.chapter}`;
            }

            // Format filed date better
            const filed = content.scraped_at ? formatLocalDate(content.scraped_at) : 'N/A';

            // Add search score if available (for search results)
            const searchScore = content.search_score ? ` (Score: ${content.search_score.toFixed(2)})` : '';

            // Extract Act document info (e.g., "Act 78 of 1945")
            const actDocument = content.act_info?.act_document || '';

            return {
              id: content._id || doc.id || Math.random().toString(),
              title: title + (isSearching ? searchScore : ''),
              description: description,
              regulationId: actDocument || content.section_number || content._id || doc.id,
              department: department,
              division: division,
              filed: filed,
              effective: content.is_active ? 'Active' : 'N/A',
              status: content.is_repealed ? 'Under Review' as const : 'Active' as const,
              url: content.source_url || sourceInfo?.url,
              sourceId: selectedSource,
              sourceName: sourceInfo?.name || 'Unknown Source',
              searchScore: content.search_score
            };
          });

          setRegulations(sourceRegulations);
        } else {
          setRegulations([]);
        }
        
      } catch (error) {
        console.error('Error fetching regulations:', error);
        toast.error('Failed to load regulations');
        setRegulations([]);
      } finally {
        setLoading(false);
      }
    };

    fetchRegulations();
  }, [selectedSource, currentPage, sources, searchQuery, isSearching, isMACSource, selectedDepartment, selectedBureau, isMCLSource, selectedChapter, selectedStatute, selectedSection]);

  // Filter sources for display (hide "Combined MCL and MAC" and "Mackinac Website")
  const displaySources = sources.filter(source => 
    !source.name.toLowerCase().includes("combined mcl and mac") &&
    !source.name.toLowerCase().includes("mackinac website")
  );

  // Filter regulations based on active tab only (search is handled server-side)
  const filteredRegulations = regulations.filter(reg => {
    if (activeTab === "all") {
      return true;
    } else {
      return savedRegulations.includes(reg.id);
    }
  });
  
  // Calculate total pages based on server-side total count
  const totalPages = Math.ceil(totalCount / itemsPerPage);

  const handleSourceChange = (sourceId: string) => {
    setSelectedSource(sourceId);
    setCurrentPage(1); // Reset to first page when source changes
    setSearch(""); // Clear search when changing sources
  };

  const handleLibraryModeChange = (mode: LibraryMode) => {
    setLibraryMode(mode);
    setSearch('');
    setSearchQuery('');
    setCurrentPage(1);
    // Auto-select appropriate source based on mode
    if (mode === 'mac') {
      setSelectedSource(MAC_SOURCE_ID);
      // Reset MCL state
      setSelectedChapter('');
      setSelectedStatute('');
      setSelectedSection('');
    } else if (mode === 'mcl') {
      setSelectedSource(MCL_SOURCE_ID);
      // Reset MAC state
      setSelectedDepartment('');
      setSelectedBureau('');
    }
  };

  const handleMACDepartmentChange = (department: string) => {
    setSelectedDepartment(department);
    setSelectedBureau('');
    setCurrentPage(1);
  };

  const handleMACBureauChange = (bureau: string) => {
    setSelectedBureau(bureau);
    setCurrentPage(1);
  };

  const handleMCLChapterChange = (chapter: string) => {
    setSelectedChapter(chapter);
    setSelectedStatute('');
    setSelectedSection('');
    setCurrentPage(1);
  };

  const handleMCLStatuteChange = (statute: string) => {
    setSelectedStatute(statute);
    setSelectedSection('');
    setCurrentPage(1);
  };

  const handleMCLSectionChange = (section: string) => {
    setSelectedSection(section);
    setCurrentPage(1);
  };

  const handleDocumentClick = (doc: any) => {
    openTab({
      id: doc.id,
      title: doc.title,
      regulationId: doc.regulationId,
    });
  };

  // A statute cited inside the document being read opens as a tab beside it (PIP-1381).
  const openReaderDocument = useCallback<OpenReaderDocument>(
    ({ id, title }) => openTab({ id, title, regulationId: title }),
    [openTab]
  );

  const hasOpenTabs = openTabs.length > 0;
  
  // Document list with pagination component for reuse
  const DocumentListWithPagination = () => (
    <FeedDocumentTable
      documents={filteredRegulations}
      searchQuery={searchQuery}
      savedRegulations={savedRegulations}
      onSave={(id) => {
        const isSaved = savedRegulations.includes(id);
        if (isSaved) {
          toast.success("Removed from saved");
        } else {
          toast.success("Added to saved");
        }
      }}
      onDocumentClick={handleDocumentClick}
      activeDocId={activeTabId}
      loading={loading}
      pagination={{
        currentPage,
        totalPages,
        totalCount,
        itemsPerPage,
        onPageChange: setCurrentPage,
      }}
    />
  );

  // Search remains connected to the same debounced query used by the library list.
  const HeaderControls = () => (
    <div className="relative w-full">
      <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
      <Input 
        placeholder="Search by title, rule number, or keyword"
        className="h-10 rounded-[10px] bg-card pl-9"
        value={search} 
        onChange={e => setSearch(e.target.value)} 
      />
    </div>
  );

  return (
    <div className="flex h-full min-h-0 flex-col bg-background">
      <div className="mx-auto w-full max-w-[1394px] shrink-0 space-y-6 px-6 pb-4 pt-12 md:px-12">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-3xl font-semibold tracking-tight">Library</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              {isSearching
                ? `Search results for “${searchQuery}” · ${totalCount.toLocaleString()} results`
                : `${totalCount.toLocaleString()} administrative rules and the Michigan Compiled Laws, in one place.`}
            </p>
          </div>
          <ModeSelector
            selectedMode={libraryMode}
            onChange={handleLibraryModeChange}
          />
        </div>
        {libraryMode !== "recent" && (
          <div className="flex flex-wrap items-center gap-3">
            <div className="min-w-[280px] flex-1">
              <HeaderControls />
            </div>
            {isMACSource && (
              <MACNavigation
                compact
                departments={macDepartments}
                bureaus={macBureaus}
                selectedDepartment={selectedDepartment}
                selectedBureau={selectedBureau}
                onDepartmentChange={handleMACDepartmentChange}
                onBureauChange={handleMACBureauChange}
                isLoading={dropdownLoading}
                documentCount={totalCount}
              />
            )}
            {isMCLSource && (
              <MCLNavigation
                compact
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
                onSaveChapter={() => {
                  const chapter = mclChapters.find((c) => c.chapter === selectedChapter);
                  if (!chapter) return;
                  setBulkSaveTarget({
                    kind: 'chapter',
                    chapter: selectedChapter,
                    title: `MCL Chapter ${selectedChapter}${chapter.description ? ` — ${chapter.description}` : ''}`,
                    sectionCount: chapter.count,
                  });
                  setBulkSaveDialogOpen(true);
                }}
                onSaveStatute={() => {
                  const statute = mclStatutes.find((s) => s.statute === selectedStatute);
                  if (!statute || !selectedChapter) return;
                  setBulkSaveTarget({
                    kind: 'act',
                    chapter: selectedChapter,
                    actName: selectedStatute,
                    title: `${selectedStatute}${statute.description ? ` — ${statute.description}` : ''}`,
                    sectionCount: statute.count,
                  });
                  setBulkSaveDialogOpen(true);
                }}
              />
            )}
          </div>
        )}
      </div>
      
      {/* Main Content */}
      <div className="mx-auto flex w-full max-w-[1394px] flex-1 min-h-0 gap-4 overflow-hidden px-6 pb-6 md:px-12">
        {libraryMode === 'recent' ? (
          <div className="flex-1 min-w-0 flex flex-col min-h-0 overflow-auto">
            <RecentlyViewedTab onBrowseClick={handleLibraryModeChange} />
          </div>
        ) : (
          <>
            {/* Left Panel - Navigation (+ document list when doc viewer is open) */}
            {hasOpenTabs && (isMACSource || isMCLSource) && (
              <div className="w-[30%] flex-shrink-0 overflow-y-auto overflow-x-hidden">
                {isMACSource && (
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
                )}
                {isMCLSource && (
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
                    onSaveChapter={() => {
                      const chapter = mclChapters.find((c) => c.chapter === selectedChapter);
                      if (!chapter) return;
                      setBulkSaveTarget({
                        kind: 'chapter',
                        chapter: selectedChapter,
                        title: `MCL Chapter ${selectedChapter}${chapter.description ? ` — ${chapter.description}` : ''}`,
                        sectionCount: chapter.count,
                      });
                      setBulkSaveDialogOpen(true);
                    }}
                    onSaveStatute={() => {
                      const statute = mclStatutes.find((s) => s.statute === selectedStatute);
                      if (!statute || !selectedChapter) return;
                      setBulkSaveTarget({
                        kind: 'act',
                        chapter: selectedChapter,
                        actName: selectedStatute,
                        title: `${selectedStatute}${statute.description ? ` — ${statute.description}` : ''}`,
                        sectionCount: statute.count,
                      });
                      setBulkSaveDialogOpen(true);
                    }}
                  />
                )}
                {hasOpenTabs && (
                  <div className="mt-4">
                    <DocumentListWithPagination />
                  </div>
                )}
              </div>
            )}

            {/* Right Panel - Document list (default) or Document Viewer (when open) */}
            {hasOpenTabs ? (
              <div className="flex-1 min-w-0 flex flex-col min-h-0 overflow-hidden border-l pl-4">
                <DocumentTabs
                  tabs={openTabs}
                  activeTabId={activeTabId}
                  onTabClick={setActiveDocTab}
                  onTabClose={closeTab}
                  onCloseAll={closeAllTabs}
                />
                {activeTabId && (
                  <div className="flex-1 min-h-0 overflow-hidden">
                    <DocumentViewerPanel
                      docId={activeTabId}
                      searchQuery={searchQuery}
                      onOpenDocument={openReaderDocument}
                      onStepDocument={stepTab}
                      readerScroll={readerScroll}
                    />
                  </div>
                )}
              </div>
            ) : (
              <div className="flex-1 min-w-0 flex flex-col min-h-0 overflow-auto">
                <DocumentListWithPagination />
              </div>
            )}
          </>
        )}
      </div>

      {bulkSaveTarget && (
        <SaveToProjectDialog
          open={bulkSaveDialogOpen}
          onOpenChange={(open) => {
            setBulkSaveDialogOpen(open);
            if (!open) setBulkSaveTarget(null);
          }}
          target={bulkSaveTarget}
          onSave={() => toast.success('Saved to project')}
        />
      )}
    </div>
  );
}
