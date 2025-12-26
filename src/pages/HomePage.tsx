import { useState, useEffect } from "react";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Search, ChevronLeft, ChevronRight } from "lucide-react";
import { Tabs, TabsList, TabsTrigger } from "../components/ui/tabs";
import { useSavedRegulations } from "../contexts/SavedRegulationsContext";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../components/ui/select";
import { Skeleton } from "../components/ui/skeleton";
import { toast } from "sonner";
import { api, MAC_SOURCE_ID, MCL_SOURCE_ID, DropdownDepartment, DropdownBureau, DropdownChapter, DropdownStatute, DropdownSection } from "../lib/api";
import { formatLocalDate } from "../utils/dateUtils";
import { FeedDocumentTable } from "../components/FeedDocumentTable";
import { useDocumentTabs } from "../components/feed/useDocumentTabs";
import { DocumentTabs } from "../components/feed/DocumentTabs";
import { DocumentViewerPanel } from "../components/feed/DocumentViewerPanel";
import { MACNavigation } from "../components/library-v2/MACNavigation";
import { MCLNavigation } from "../components/library-v2/MCLNavigation";
import { cn } from "@/lib/utils";

export default function HomePage() {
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
  
  // Document tabs state
  const { openTabs, activeTabId, openTab, closeTab, setActiveTab: setActiveDocTab } = useDocumentTabs();
  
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
  
  const itemsPerPage = 10;
  const isMACSource = selectedSource === MAC_SOURCE_ID;
  const isMCLSource = selectedSource === MCL_SOURCE_ID;

  // Fetch sources on component mount
  useEffect(() => {
    const fetchSources = async () => {
      try {
        const sources = await api.getSources();
        setSources(sources);
        
        // Set default source (first one)
        if (sources.length > 0) {
          setSelectedSource(sources[0].id);
        }
      } catch (error) {
        console.error('Error fetching sources:', error);
        toast.error('Failed to load sources');
      }
    };

    fetchSources();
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

            // Create a better title
            let title = 'Untitled Regulation';
            if (content.title && content.title !== 'undefined') {
              title = content.title;
            } else if (content.section_number) {
              title = `Section ${content.section_number}`;
            } else if (content.chapter) {
              title = `Chapter ${content.chapter}`;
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

  // Filter sources for display (hide "Combined MCL and MAC")
  const displaySources = sources.filter(source => 
    !source.name.toLowerCase().includes("combined mcl and mac")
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

  const hasOpenTabs = openTabs.length > 0;
  
  return (
    <div className="h-screen flex flex-col bg-mine-shaft-50">
      {/* Header */}
      <div className="p-6 pb-0 shrink-0">
        <div className="flex justify-between items-center mb-6">
          <div className="flex items-center gap-4">
            <h1 className="text-2xl font-bold">{isSearching ? `Search Results for "${searchQuery}"` : 'Feed'}</h1>
          </div>
          <div className="flex space-x-3 items-center">
            <div className="relative w-64">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input 
                placeholder="Search regulations..." 
                className="pl-9 bg-white border-0 outline-none focus-visible:ring-0" 
                value={search} 
                onChange={e => setSearch(e.target.value)} 
              />
            </div>
            
            <Select value={selectedSource} onValueChange={handleSourceChange}>
              <SelectTrigger className="w-[200px] bg-white">
                <SelectValue placeholder="Select a source" />
              </SelectTrigger>
              <SelectContent>
                {displaySources.map((source) => (
                  <SelectItem key={source.id} value={source.id}>
                    {source.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Tabs value={activeTab} onValueChange={setActiveTab}>
              <TabsList className="bg-mine-shaft-100">
                <TabsTrigger value="all" className="data-[state=active]:bg-mine-shaft-900 data-[state=active]:text-white">All</TabsTrigger>
                <TabsTrigger value="saved" className="data-[state=active]:bg-mine-shaft-600 data-[state=active]:text-white">Saved</TabsTrigger>
              </TabsList>
            </Tabs>
          </div>
        </div>
      </div>
      
      {/* Main Content - Split View */}
      <div className="flex-1 flex min-h-0 px-6 pb-6 gap-4 overflow-hidden">
        {/* Left Panel - Navigation (30% when MAC/MCL) */}
        {(isMACSource || isMCLSource) && (
          <div className={cn(
            "w-[30%] flex-shrink-0 flex flex-col min-w-0 transition-all duration-300 ease-in-out",
            hasOpenTabs && "min-h-0"
          )}>
            {/* MAC Navigation */}
            {isMACSource && (
              <div className={cn("flex-shrink-0", hasOpenTabs && "mb-4")}>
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
            
            {/* MCL Navigation */}
            {isMCLSource && (
              <div className={cn("flex-shrink-0", hasOpenTabs && "mb-4")}>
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
            
            {/* Document List - Only shown here when viewer is open */}
            {hasOpenTabs && (
              <div className="flex-1 min-h-0 overflow-auto">
                {loading ? (
                  <div className="space-y-4">
                    {Array.from({ length: 6 }).map((_, index) => (
                      <div key={index} className="border border-mine-shaft-100 rounded-lg p-4 bg-card my-[14px]">
                        <div className="w-full">
                          <div className="flex items-baseline gap-2 mb-1">
                            <Skeleton className="h-4 w-16" />
                            <Skeleton className="h-5 w-64" />
                          </div>
                          <Skeleton className="h-4 w-48 mb-2" />
                          <div className="space-y-1 mb-3">
                            <Skeleton className="h-4 w-full" />
                            <Skeleton className="h-4 w-full" />
                            <Skeleton className="h-4 w-3/4" />
                          </div>
                          <div className="flex justify-between items-center mt-3">
                            <div className="flex items-center gap-4">
                              <Skeleton className="h-3 w-20" />
                              <Skeleton className="h-3 w-24" />
                            </div>
                            <Skeleton className="h-5 w-16 rounded-full" />
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <>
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
                    />
                    
                    <div className="flex justify-between items-center mt-6">
                      <div className="text-sm text-muted-foreground">
                        Showing {totalCount > 0 ? (currentPage - 1) * itemsPerPage + 1 : 0} to {Math.min(currentPage * itemsPerPage, totalCount)} of {totalCount} rules
                      </div>
                      
                      <div className="flex space-x-2">
                        <Button variant="outline" size="sm" onClick={() => setCurrentPage(p => Math.max(1, p - 1))} disabled={currentPage === 1} className="hover:bg-shakespeare-50 hover:text-shakespeare-700 hover:border-shakespeare-300">
                          <ChevronLeft className="h-4 w-4" />
                          <span className="ml-1">Previous</span>
                        </Button>
                        
                        {totalPages <= 5 ?
                          Array.from({
                            length: totalPages
                          }, (_, i) => i + 1).map(pageNum => <Button key={pageNum} variant={currentPage === pageNum ? "default" : "outline"} size="sm" onClick={() => setCurrentPage(pageNum)} className={currentPage === pageNum ? "bg-shakespeare-500 hover:bg-shakespeare-50 text-white hover:text-shakespeare-700" : "hover:bg-shakespeare-50 hover:text-shakespeare-700 hover:border-shakespeare-300"}>
                                {pageNum}
                              </Button>) :
                          <>
                            <Button variant={currentPage === 1 ? "default" : "outline"} size="sm" onClick={() => setCurrentPage(1)} className={currentPage === 1 ? "bg-shakespeare-500 hover:bg-shakespeare-50 text-white hover:text-shakespeare-700" : "hover:bg-shakespeare-50 hover:text-shakespeare-700 hover:border-shakespeare-300"}>
                              1
                            </Button>
                            
                            {currentPage > 3 && <Button variant="outline" size="sm" disabled>
                                ...
                              </Button>}
                            
                            {currentPage > 2 && <Button variant="outline" size="sm" onClick={() => setCurrentPage(currentPage - 1)} className="hover:bg-shakespeare-50 hover:text-shakespeare-700 hover:border-shakespeare-300">
                                {currentPage - 1}
                              </Button>}
                            
                            {currentPage !== 1 && currentPage !== totalPages && <Button variant="default" size="sm" className="bg-shakespeare-500 hover:bg-shakespeare-50 text-white hover:text-shakespeare-700">
                                {currentPage}
                              </Button>}
                            
                            {currentPage < totalPages - 1 && <Button variant="outline" size="sm" onClick={() => setCurrentPage(currentPage + 1)} className="hover:bg-shakespeare-50 hover:text-shakespeare-700 hover:border-shakespeare-300">
                                {currentPage + 1}
                              </Button>}
                            
                            {currentPage < totalPages - 2 && <Button variant="outline" size="sm" disabled>
                                ...
                              </Button>}
                            
                            <Button variant={currentPage === totalPages ? "default" : "outline"} size="sm" onClick={() => setCurrentPage(totalPages)} className={currentPage === totalPages ? "bg-shakespeare-500 hover:bg-shakespeare-50 text-white hover:text-shakespeare-700" : "hover:bg-shakespeare-50 hover:text-shakespeare-700 hover:border-shakespeare-300"}>
                              {totalPages}
                            </Button>
                          </>}
                        
                        <Button variant="outline" size="sm" onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))} disabled={currentPage === totalPages} className="hover:bg-shakespeare-50 hover:text-shakespeare-700 hover:border-shakespeare-300">
                          <span className="mr-1">Next</span>
                          <ChevronRight className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                  </>
                )}
              </div>
            )}
          </div>
        )}

        {/* Right Panel - Document List OR Document Viewer (70%) */}
        <div className="flex-1 min-w-0 flex flex-col min-h-0 overflow-hidden">
          {hasOpenTabs ? (
            /* Document Viewer when tabs are open */
            <div className="flex-1 flex flex-col min-h-0 border-l border-border pl-4">
              <div className="bg-card rounded-lg flex flex-col flex-1 min-h-0 overflow-hidden">
                <DocumentTabs
                  tabs={openTabs}
                  activeTabId={activeTabId}
                  onTabClick={setActiveDocTab}
                  onTabClose={closeTab}
                />
                {activeTabId && (
                  <div className="flex-1 min-h-0 overflow-hidden">
                    <DocumentViewerPanel 
                      docId={activeTabId} 
                      searchQuery={searchQuery}
                    />
                  </div>
                )}
              </div>
            </div>
          ) : (
            /* Document List when no tabs are open */
            <div className="flex-1 min-h-0 overflow-auto">
              {loading ? (
                <div className="space-y-4">
                  {Array.from({ length: 6 }).map((_, index) => (
                    <div key={index} className="border border-mine-shaft-100 rounded-lg p-4 bg-card my-[14px]">
                      <div className="w-full">
                        <div className="flex items-baseline gap-2 mb-1">
                          <Skeleton className="h-4 w-16" />
                          <Skeleton className="h-5 w-64" />
                        </div>
                        <Skeleton className="h-4 w-48 mb-2" />
                        <div className="space-y-1 mb-3">
                          <Skeleton className="h-4 w-full" />
                          <Skeleton className="h-4 w-full" />
                          <Skeleton className="h-4 w-3/4" />
                        </div>
                        <div className="flex justify-between items-center mt-3">
                          <div className="flex items-center gap-4">
                            <Skeleton className="h-3 w-20" />
                            <Skeleton className="h-3 w-24" />
                          </div>
                          <Skeleton className="h-5 w-16 rounded-full" />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <>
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
                  />
                  
                  <div className="flex justify-between items-center mt-6">
                    <div className="text-sm text-muted-foreground">
                      Showing {totalCount > 0 ? (currentPage - 1) * itemsPerPage + 1 : 0} to {Math.min(currentPage * itemsPerPage, totalCount)} of {totalCount} rules
                    </div>
                    
                    <div className="flex space-x-2">
                      <Button variant="outline" size="sm" onClick={() => setCurrentPage(p => Math.max(1, p - 1))} disabled={currentPage === 1} className="hover:bg-shakespeare-50 hover:text-shakespeare-700 hover:border-shakespeare-300">
                        <ChevronLeft className="h-4 w-4" />
                        <span className="ml-1">Previous</span>
                      </Button>
                      
                      {totalPages <= 5 ?
                        Array.from({
                          length: totalPages
                        }, (_, i) => i + 1).map(pageNum => <Button key={pageNum} variant={currentPage === pageNum ? "default" : "outline"} size="sm" onClick={() => setCurrentPage(pageNum)} className={currentPage === pageNum ? "bg-shakespeare-500 hover:bg-shakespeare-50 text-white hover:text-shakespeare-700" : "hover:bg-shakespeare-50 hover:text-shakespeare-700 hover:border-shakespeare-300"}>
                              {pageNum}
                            </Button>) :
                        <>
                          <Button variant={currentPage === 1 ? "default" : "outline"} size="sm" onClick={() => setCurrentPage(1)} className={currentPage === 1 ? "bg-shakespeare-500 hover:bg-shakespeare-50 text-white hover:text-shakespeare-700" : "hover:bg-shakespeare-50 hover:text-shakespeare-700 hover:border-shakespeare-300"}>
                            1
                          </Button>
                          
                          {currentPage > 3 && <Button variant="outline" size="sm" disabled>
                              ...
                            </Button>}
                          
                          {currentPage > 2 && <Button variant="outline" size="sm" onClick={() => setCurrentPage(currentPage - 1)} className="hover:bg-shakespeare-50 hover:text-shakespeare-700 hover:border-shakespeare-300">
                              {currentPage - 1}
                            </Button>}
                          
                          {currentPage !== 1 && currentPage !== totalPages && <Button variant="default" size="sm" className="bg-shakespeare-500 hover:bg-shakespeare-50 text-white hover:text-shakespeare-700">
                              {currentPage}
                            </Button>}
                          
                          {currentPage < totalPages - 1 && <Button variant="outline" size="sm" onClick={() => setCurrentPage(currentPage + 1)} className="hover:bg-shakespeare-50 hover:text-shakespeare-700 hover:border-shakespeare-300">
                              {currentPage + 1}
                            </Button>}
                          
                          {currentPage < totalPages - 2 && <Button variant="outline" size="sm" disabled>
                              ...
                            </Button>}
                          
                          <Button variant={currentPage === totalPages ? "default" : "outline"} size="sm" onClick={() => setCurrentPage(totalPages)} className={currentPage === totalPages ? "bg-shakespeare-500 hover:bg-shakespeare-50 text-white hover:text-shakespeare-700" : "hover:bg-shakespeare-50 hover:text-shakespeare-700 hover:border-shakespeare-300"}>
                            {totalPages}
                          </Button>
                        </>}
                      
                      <Button variant="outline" size="sm" onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))} disabled={currentPage === totalPages} className="hover:bg-shakespeare-50 hover:text-shakespeare-700 hover:border-shakespeare-300">
                        <span className="mr-1">Next</span>
                        <ChevronRight className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
