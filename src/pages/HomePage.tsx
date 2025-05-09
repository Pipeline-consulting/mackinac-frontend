
import { useState } from "react";
import { mockRegulations } from "../data/mockData";
import { StatusBadge } from "../components/StatusBadge";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Search, Filter, ChevronLeft, ChevronRight, Bookmark, BookmarkCheck } from "lucide-react";
import { Link } from "react-router-dom";
import { Tabs, TabsList, TabsTrigger } from "../components/ui/tabs";

export default function HomePage() {
  const [search, setSearch] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [activeTab, setActiveTab] = useState("all");
  const [savedRegulations, setSavedRegulations] = useState<string[]>([]);
  
  const itemsPerPage = 5;
  
  // Filter regulations based on search and active tab
  const filteredRegulations = mockRegulations.filter(reg => {
    const matchesSearch = reg.title.toLowerCase().includes(search.toLowerCase()) || 
                          reg.description.toLowerCase().includes(search.toLowerCase());
    
    if (activeTab === "all") {
      return matchesSearch;
    } else {
      return matchesSearch && savedRegulations.includes(reg.id);
    }
  });
  
  const paginatedRegulations = filteredRegulations.slice(
    (currentPage - 1) * itemsPerPage, 
    currentPage * itemsPerPage
  );
  
  const totalPages = Math.ceil(filteredRegulations.length / itemsPerPage);
  
  const toggleSaved = (id: string, event: React.MouseEvent) => {
    event.preventDefault();
    event.stopPropagation();
    
    setSavedRegulations(prev => 
      prev.includes(id) 
        ? prev.filter(regId => regId !== id) 
        : [...prev, id]
    );
  };

  return <div className="p-6">
      <div className="flex justify-between items-center mb-6">
        <div className="flex items-center gap-4">
          <h1 className="text-2xl font-bold">Feed</h1>
          <Tabs value={activeTab} onValueChange={setActiveTab} className="w-[200px]">
            <TabsList>
              <TabsTrigger value="all">All</TabsTrigger>
              <TabsTrigger value="saved">Saved</TabsTrigger>
            </TabsList>
          </Tabs>
        </div>
        <div className="flex space-x-3">
          <div className="relative w-64">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input placeholder="Search regulations..." className="pl-9" value={search} onChange={e => setSearch(e.target.value)} />
          </div>
          
          <Button variant="outline">
            <Filter className="h-4 w-4 mr-2" />
            Filters
          </Button>
        </div>
      </div>
      
      <div className="mb-6">
        <div className="flex justify-between items-center mb-3">
          <h2 className="text-lg font-medium">Recent Rules and Statements</h2>
          <div className="text-sm text-muted-foreground">
            From Michigan Secretary of State Elections Division
          </div>
        </div>
        
        <div className="space-y-6">
          {paginatedRegulations.map(regulation => (
            <Link to={`/regulation/${regulation.id}`} key={regulation.id}>
              <div className="border rounded-lg p-4 hover:shadow-md transition-shadow bg-card my-[11px]">
                <div className="flex justify-between items-start">
                  <div>
                    <div className="flex items-center space-x-2 mb-1">
                      <div className="text-sm text-muted-foreground">{regulation.regulationId}</div>
                      <h3 className="text-lg font-medium">{regulation.title}</h3>
                    </div>
                    <div className="text-sm text-muted-foreground mb-2">
                      {regulation.department} - {regulation.division}
                    </div>
                    <p className="text-sm">{regulation.description}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button 
                      variant="ghost" 
                      size="icon" 
                      onClick={(e) => toggleSaved(regulation.id, e)}
                      className="h-8 w-8"
                    >
                      {savedRegulations.includes(regulation.id) ? 
                        <BookmarkCheck className="h-5 w-5 text-primary" /> : 
                        <Bookmark className="h-5 w-5" />
                      }
                    </Button>
                    <StatusBadge status={regulation.status} />
                  </div>
                </div>
                
                <div className="flex justify-between items-center mt-3 text-xs text-muted-foreground">
                  <div>Filed: {regulation.filed}</div>
                  <div>Effective: {regulation.effective}</div>
                </div>
              </div>
            </Link>
          ))}
        </div>
        
        <div className="flex justify-between items-center mt-6">
          <div className="text-sm text-muted-foreground">
            Showing {filteredRegulations.length > 0 ? (currentPage - 1) * itemsPerPage + 1 : 0} to {Math.min(currentPage * itemsPerPage, filteredRegulations.length)} of {filteredRegulations.length} rules
          </div>
          
          <div className="flex space-x-2">
            <Button variant="outline" size="sm" onClick={() => setCurrentPage(p => Math.max(1, p - 1))} disabled={currentPage === 1}>
              <ChevronLeft className="h-4 w-4" />
              <span className="ml-1">Previous</span>
            </Button>
            
            {Array.from({
            length: Math.min(totalPages, 3)
          }, (_, i) => {
            const pageNum = i + 1;
            return <Button key={pageNum} variant={currentPage === pageNum ? "default" : "outline"} size="sm" onClick={() => setCurrentPage(pageNum)}>
                  {pageNum}
                </Button>;
          })}
            
            {totalPages > 3 && <Button variant={currentPage === totalPages ? "default" : "outline"} size="sm" onClick={() => setCurrentPage(totalPages)}>
                {totalPages}
              </Button>}
            
            <Button variant="outline" size="sm" onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))} disabled={currentPage === totalPages}>
              <span className="mr-1">Next</span>
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </div>
    </div>;
}
