import { useState } from "react";
import { mockRegulations } from "../data/mockData";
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

export default function HomePage() {
  const [search, setSearch] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [activeTab, setActiveTab] = useState("all");
  const { savedRegulations } = useSavedRegulations();
  
  // Get unique departments from regulations for our sources filter
  const departments = [...new Set(mockRegulations.map(reg => reg.department))];
  const [selectedSources, setSelectedSources] = useState<string[]>(departments);
  
  const itemsPerPage = 10;

  // Filter regulations based on search, active tab, and selected sources
  const filteredRegulations = mockRegulations.filter(reg => {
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
  
  return <div className="p-6 bg-mine-shaft-50 min-h-screen">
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
        
        <div className="space-y-4">
          {paginatedRegulations.map(regulation => <Link to={`/regulation/${regulation.id}`} key={regulation.id}>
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
            </Link>)}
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
      </div>
    </div>;
}
