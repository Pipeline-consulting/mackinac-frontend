import { useState, useEffect } from "react";
import { StatusBadge } from "../components/StatusBadge";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Search, ChevronLeft, ChevronRight } from "lucide-react";
import { Link } from "react-router-dom";
import { Tabs, TabsList, TabsTrigger } from "../components/ui/tabs";
import { useSavedRegulations } from "../contexts/SavedRegulationsContext";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../components/ui/select";
import { Skeleton } from "../components/ui/skeleton";
import { toast } from "sonner";

export default function HomePage() {
  const [search, setSearch] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [activeTab, setActiveTab] = useState("all");
  const { savedRegulations } = useSavedRegulations();
  const [regulations, setRegulations] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [sources, setSources] = useState<any[]>([]);
  const [selectedSource, setSelectedSource] = useState<string>("");
  const [totalCount, setTotalCount] = useState<number>(0);
  
  const itemsPerPage = 10;

  // Fetch sources on component mount
  useEffect(() => {
    const fetchSources = async () => {
      try {
        const sourcesResponse = await fetch('https://mackinac-research-api-production.up.railway.app/sources', {
          headers: {
            'accept': 'application/json'
          }
        });

        if (!sourcesResponse.ok) {
          throw new Error(`HTTP error! status: ${sourcesResponse.status}`);
        }

        const sourcesData = await sourcesResponse.json();
        setSources(sourcesData.sources);
        
        // Set default source (first one)
        if (sourcesData.sources.length > 0) {
          setSelectedSource(sourcesData.sources[0].id);
        }
      } catch (error) {
        console.error('Error fetching sources:', error);
        toast.error('Failed to load sources');
      }
    };

    fetchSources();
  }, []);

  // Fetch regulations when selected source changes
  useEffect(() => {
    if (!selectedSource) return;

    const fetchRegulations = async () => {
      try {
        setLoading(true);
        
        const documentsResponse = await fetch(
          `https://mackinac-research-api-production.up.railway.app/sources/${selectedSource}/documents?page=${currentPage}&page_size=${itemsPerPage}`,
          {
            headers: {
              'accept': 'application/json'
            }
          }
        );

        if (!documentsResponse.ok) {
          throw new Error(`HTTP error! status: ${documentsResponse.status}`);
        }

        const documentsData = await documentsResponse.json();
        const sourceInfo = sources.find(s => s.id === selectedSource);
        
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
            let filed = 'N/A';
            if (content.scraped_at) {
              try {
                const date = new Date(content.scraped_at);
                filed = date.toLocaleDateString();
              } catch {
                filed = content.scraped_at;
              }
            }

            return {
              id: content._id || doc.id || Math.random().toString(),
              title: title,
              description: description,
              regulationId: content.section_number || content._id || doc.id,
              department: department,
              division: division,
              filed: filed,
              effective: content.is_active ? 'Active' : 'N/A',
              status: content.is_repealed ? 'Under Review' as const : 'Active' as const,
              url: content.source_url || sourceInfo?.url,
              sourceId: selectedSource,
              sourceName: sourceInfo?.name || 'Unknown Source'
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
  }, [selectedSource, currentPage, sources]);

  // Filter regulations based on search and active tab
  const filteredRegulations = regulations.filter(reg => {
    const matchesSearch = reg.title.toLowerCase().includes(search.toLowerCase()) || 
                         reg.description.toLowerCase().includes(search.toLowerCase()) || 
                         reg.regulationId.toLowerCase().includes(search.toLowerCase()) || 
                         reg.department.toLowerCase().includes(search.toLowerCase());
    
    if (activeTab === "all") {
      return matchesSearch;
    } else {
      return matchesSearch && savedRegulations.includes(reg.id);
    }
  });
  
  // Calculate total pages based on server-side total count
  const totalPages = Math.ceil(totalCount / itemsPerPage);

  const handleSourceChange = (sourceId: string) => {
    setSelectedSource(sourceId);
    setCurrentPage(1); // Reset to first page when source changes
  };
  
  return (
    <div className="p-6 bg-mine-shaft-50 min-h-screen">
      <div className="flex justify-between items-center mb-6">
        <div className="flex items-center gap-4">
          <h1 className="text-2xl font-bold">Feed</h1>
          <Tabs value={activeTab} onValueChange={setActiveTab} className="w-[200px]">
            <TabsList className="bg-mine-shaft-100">
              <TabsTrigger value="all" className="data-[state=active]:bg-mine-shaft-900 data-[state=active]:text-white">All</TabsTrigger>
              <TabsTrigger value="saved" className="data-[state=active]:bg-mine-shaft-600 data-[state=active]:text-white">Saved</TabsTrigger>
            </TabsList>
          </Tabs>
        </div>
        <div className="flex space-x-3">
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
              {sources.map((source) => (
                <SelectItem key={source.id} value={source.id}>
                  {source.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>
      
      <div className="mb-6">
        {loading ? (
          <div className="space-y-4">
            {Array.from({ length: 6 }).map((_, index) => (
              <div key={index} className="border border-mine-shaft-100 rounded-lg p-4 bg-card my-[14px]">
                <div className="w-full">
                  {/* Rule ID + Title skeleton */}
                  <div className="flex items-baseline gap-2 mb-1">
                    <Skeleton className="h-4 w-16" />
                    <Skeleton className="h-5 w-64" />
                  </div>
                  
                  {/* Department - Division skeleton */}
                  <Skeleton className="h-4 w-48 mb-2" />
                  
                  {/* Description skeleton */}
                  <div className="space-y-1 mb-3">
                    <Skeleton className="h-4 w-full" />
                    <Skeleton className="h-4 w-full" />
                    <Skeleton className="h-4 w-3/4" />
                  </div>
                  
                  {/* Footer with dates and status skeleton */}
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
            <div className="space-y-4">
              {filteredRegulations.length === 0 ? (
                <div className="text-center py-12">
                  <p className="text-muted-foreground">No regulations found matching your criteria.</p>
                </div>
              ) : (
                filteredRegulations.map(regulation => (
                  <Link to={`/regulation/${regulation.id}`} key={regulation.id}>
                    <div className="border border-mine-shaft-100 rounded-lg p-4 hover:shadow-md transition-shadow bg-card my-[14px]">
                      <div className="flex justify-between items-start">
                        <div className="w-full">
                          {/* Title: Rule Set Number + Rule Set Title */}
                          <div className="flex items-baseline gap-2 mb-1">
                            <span className="text-sm font-medium text-muted-foreground">{regulation.regulationId}</span>
                            <h3 className="text-lg font-medium">{regulation.title}</h3>
                          </div>
                          
                          {/* Department - Bureau */}
                          <div className="text-sm text-muted-foreground mb-2">
                            {regulation.department} - {regulation.division}
                          </div>
                          
                          {/* Quick Summary */}
                          <p className="text-sm mb-3">{regulation.description}</p>
                          
                          {/* Filing Date and Effective Date */}
                          <div className="flex justify-between items-center mt-3 text-xs">
                            <div className="flex items-center gap-4">
                              <div>
                                <span className="text-muted-foreground">Filed:</span> {regulation.filed}
                              </div>
                              <div>
                                <span className="text-muted-foreground">Effective:</span> {regulation.effective}
                              </div>
                            </div>
                            
                            <div>
                              <StatusBadge status={regulation.status} />
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  </Link>
                ))
              )}
            </div>
            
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
              // Display all pages if there are 5 or fewer
              Array.from({
                length: totalPages
              }, (_, i) => i + 1).map(pageNum => <Button key={pageNum} variant={currentPage === pageNum ? "default" : "outline"} size="sm" onClick={() => setCurrentPage(pageNum)} className={currentPage === pageNum ? "bg-shakespeare-500 hover:bg-shakespeare-50 text-white hover:text-shakespeare-700" : "hover:bg-shakespeare-50 hover:text-shakespeare-700 hover:border-shakespeare-300"}>
                    {pageNum}
                  </Button>) :
              // Display pagination with ellipsis for many pages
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
    </div>
  );
}
