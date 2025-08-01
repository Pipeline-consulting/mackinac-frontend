import { useState, useEffect } from "react";
import { StatusBadge } from "../components/StatusBadge";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Search, Filter, ChevronLeft, ChevronRight, Check } from "lucide-react";
import { Link } from "react-router-dom";
import { Tabs, TabsList, TabsTrigger } from "../components/ui/tabs";
import { useSavedRegulations } from "../contexts/SavedRegulationsContext";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  DropdownMenuItem,
} from "../components/ui/dropdown-menu";
import { Checkbox } from "../components/ui/checkbox";
import { toast } from "sonner";

export default function HomePage() {
  const [search, setSearch] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [activeTab, setActiveTab] = useState("all");
  const { savedRegulations } = useSavedRegulations();
  const [regulations, setRegulations] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  
  // Get unique departments from regulations for our sources filter
  const [departments, setDepartments] = useState<string[]>([]);
  const [selectedSources, setSelectedSources] = useState<string[]>([]);
  
  const itemsPerPage = 10;

  // Fetch regulations from all sources
  useEffect(() => {
    const fetchRegulations = async () => {
      try {
        setLoading(true);
        
        // First, get all sources
        const sourcesResponse = await fetch('https://mackinac-research-api-production.up.railway.app/sources', {
          headers: {
            'accept': 'application/json'
          }
        });

        if (!sourcesResponse.ok) {
          throw new Error(`HTTP error! status: ${sourcesResponse.status}`);
        }

        const sourcesData = await sourcesResponse.json();
        
        // Then fetch documents from each source
        const allRegulations: any[] = [];
        const allDepartments: string[] = [];

        for (const source of sourcesData.sources) {
          try {
            const documentsResponse = await fetch(
              `https://mackinac-research-api-production.up.railway.app/sources/${source.id}/documents?page=1&page_size=20`,
              {
                headers: {
                  'accept': 'application/json'
                }
              }
            );

            if (documentsResponse.ok) {
              const documentsData = await documentsResponse.json();
              
              // Ensure we have valid documents array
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
                  let department = source.name;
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
                    url: content.source_url || source.url,
                    sourceId: source.id,
                    sourceName: source.name
                  };
                });

                allRegulations.push(...sourceRegulations);
                
                // Extract departments for filtering
                sourceRegulations.forEach((reg: any) => {
                  if (reg.department && !allDepartments.includes(reg.department)) {
                    allDepartments.push(reg.department);
                  }
                });
              }
            }
          } catch (docError) {
            console.error(`Error fetching documents for source ${source.id}:`, docError);
            // Continue with other sources even if one fails
          }
        }

        setRegulations(allRegulations);
        setDepartments(allDepartments);
        setSelectedSources(allDepartments); // Initially select all sources
        
      } catch (error) {
        console.error('Error fetching regulations:', error);
        toast.error('Failed to load regulations');
      } finally {
        setLoading(false);
      }
    };

    fetchRegulations();
  }, []);

  // Filter regulations based on search, active tab, and selected sources
  const filteredRegulations = regulations.filter(reg => {
    const matchesSearch = reg.title.toLowerCase().includes(search.toLowerCase()) || 
                         reg.description.toLowerCase().includes(search.toLowerCase()) || 
                         reg.regulationId.toLowerCase().includes(search.toLowerCase()) || 
                         reg.department.toLowerCase().includes(search.toLowerCase());
    const matchesSources = selectedSources.includes(reg.department);
    
    if (activeTab === "all") {
      return matchesSearch && matchesSources;
    } else {
      return matchesSearch && savedRegulations.includes(reg.id) && matchesSources;
    }
  });
  
  const paginatedRegulations = filteredRegulations.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);
  const totalPages = Math.ceil(filteredRegulations.length / itemsPerPage);

  const toggleSource = (source: string) => {
    setSelectedSources(current => 
      current.includes(source)
        ? current.filter(s => s !== source)
        : [...current, source]
    );
    setCurrentPage(1); // Reset to first page when filter changes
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
          
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button className="bg-mine-shaft-800 text-white hover:bg-shakespeare-50 hover:text-shakespeare-700">
                <Filter className="h-4 w-4 mr-2 text-white" />
                Sources
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent className="w-56" align="end">
              <DropdownMenuLabel>Filter by Source</DropdownMenuLabel>
              <DropdownMenuSeparator />
              
              {departments.map((department) => (
                <DropdownMenuItem
                  key={department}
                  className="flex items-center gap-2"
                  onSelect={(e) => {
                    e.preventDefault();
                    toggleSource(department);
                  }}
                >
                  <Checkbox 
                    id={`source-${department}`}
                    checked={selectedSources.includes(department)}
                    onCheckedChange={() => toggleSource(department)}
                    className="mr-1"
                  />
                  {department}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
      
      <div className="mb-6">
        {loading ? (
          <div className="flex justify-center items-center py-12">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-shakespeare-500"></div>
            <span className="ml-3 text-muted-foreground">Loading regulations...</span>
          </div>
        ) : (
          <>
            <div className="space-y-4">
              {paginatedRegulations.length === 0 ? (
                <div className="text-center py-12">
                  <p className="text-muted-foreground">No regulations found matching your criteria.</p>
                </div>
              ) : (
                paginatedRegulations.map(regulation => (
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
                Showing {filteredRegulations.length > 0 ? (currentPage - 1) * itemsPerPage + 1 : 0} to {Math.min(currentPage * itemsPerPage, filteredRegulations.length)} of {filteredRegulations.length} rules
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
