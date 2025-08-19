import React, { useState, useEffect } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { MCLStatute, MCLChapter } from "@/types";
import { MCLHierarchy } from "@/components/mcl/MCLHierarchy";
import { StatuteModal } from "@/components/mcl/StatuteModal";
import { SearchBar } from "@/components/mcl/SearchBar";
import { BookOpen, Search, TreePine, Loader2, ChevronLeft, ChevronRight } from "lucide-react";
import { mclDataService } from "@/services/mclDataService";
import { useToast } from "@/hooks/use-toast";
import { Pagination, PaginationContent, PaginationItem, PaginationLink, PaginationNext, PaginationPrevious } from "@/components/ui/pagination";

export default function MCLPage() {
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedStatute, setSelectedStatute] = useState<MCLStatute | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [viewMode, setViewMode] = useState<"hierarchy" | "flat">("hierarchy");
  const [mclData, setMclData] = useState<MCLChapter[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchLoading, setSearchLoading] = useState(false);
  const [statistics, setStatistics] = useState({ totalChapters: 0, totalActs: 0, totalStatutes: 0 });
  const [currentPage, setCurrentPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [totalPages, setTotalPages] = useState(1);
  const { toast } = useToast();

  // Load initial data
  useEffect(() => {
    const loadInitialData = async () => {
      try {
        setLoading(true);
        const [result, stats] = await Promise.all([
          mclDataService.loadInitialData(),
          mclDataService.getStatistics()
        ]);
        setMclData(result.chapters);
        setHasMore(result.hasMore);
        setTotalPages(result.totalPages);
        setStatistics(stats);
      } catch (error) {
        console.error('Error loading MCL data:', error);
        toast({
          title: "Error Loading Data",
          description: "Failed to load Michigan Compiled Laws. Please try again.",
          variant: "destructive",
        });
      } finally {
        setLoading(false);
      }
    };

    loadInitialData();
  }, [toast]);

  // Load specific page
  const loadPage = async (page: number) => {
    if (searchQuery.trim()) return; // Don't paginate during search
    
    try {
      setLoading(true);
      setCurrentPage(page);
      const result = await mclDataService.loadPage(page);
      setMclData(result.chapters);
      setHasMore(result.hasMore);
      setTotalPages(result.totalPages);
    } catch (error) {
      console.error('Error loading page:', error);
      toast({
        title: "Error Loading Page",
        description: "Failed to load page. Please try again.",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  // Handle search with debouncing
  useEffect(() => {
    const performSearch = async () => {
      if (!searchQuery.trim()) {
        // Reset to first page when clearing search
        setCurrentPage(1);
        try {
          setSearchLoading(true);
          const result = await mclDataService.loadInitialData();
          setMclData(result.chapters);
          setHasMore(result.hasMore);
          setTotalPages(result.totalPages);
        } catch (error) {
          console.error('Error loading initial data:', error);
        } finally {
          setSearchLoading(false);
        }
        return;
      }

      try {
        setSearchLoading(true);
        const result = await mclDataService.searchDocuments(searchQuery);
        setMclData(result.chapters);
        setHasMore(false); // Disable pagination during search
        setTotalPages(1);
      } catch (error) {
        console.error('Error searching MCL data:', error);
        toast({
          title: "Search Error",
          description: "Failed to search documents. Please try again.",
          variant: "destructive",
        });
      } finally {
        setSearchLoading(false);
      }
    };

    performSearch();
  }, [searchQuery, toast]);

  const handleStatuteClick = (statute: MCLStatute) => {
    setSelectedStatute(statute);
    setIsModalOpen(true);
  };

  return (
    <div className="min-h-screen bg-background">
      <div className="container mx-auto px-6 py-8">
        {/* Header */}
        <div className="mb-6">
          <h1 className="text-2xl font-bold">Michigan Compiled Laws</h1>
        </div>

        {/* Statistics */}
        {!loading && (
          <Card className="mb-6">
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div className="flex gap-6 text-sm text-muted-foreground">
                  <span>{statistics.totalChapters} Chapters</span>
                  <span>{statistics.totalActs} Acts</span>
                  <span>{statistics.totalStatutes} Statutes</span>
                </div>
                {(searchLoading || loading) && (
                  <div className="flex items-center gap-2 text-sm text-muted-foreground">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    {searchLoading ? 'Searching...' : 'Loading...'}
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
        )}

        {/* Search and View Controls */}
        <Card className="mb-6">
          <CardContent className="p-6">
            <div className="flex flex-col md:flex-row gap-4 items-start md:items-center justify-between">
              <div className="flex-1 max-w-md">
                <SearchBar
                  searchQuery={searchQuery}
                  onSearchChange={setSearchQuery}
                  placeholder="Search chapters, acts, or statutes..."
                />
              </div>
              <div className="flex gap-2">
                <Button
                  variant={viewMode === "hierarchy" ? "default" : "outline"}
                  size="sm"
                  onClick={() => setViewMode("hierarchy")}
                  className="flex items-center gap-2"
                  disabled={loading}
                >
                  <TreePine className="h-4 w-4" />
                  Hierarchy
                </Button>
                <Button
                  variant={viewMode === "flat" ? "default" : "outline"}
                  size="sm"
                  onClick={() => setViewMode("flat")}
                  className="flex items-center gap-2"
                  disabled={loading}
                >
                  <BookOpen className="h-4 w-4" />
                  Flat List
                </Button>
              </div>
            </div>
            
            {searchQuery && (
              <div className="mt-4 flex items-center gap-2">
                <Badge variant="secondary">
                  Searching for: "{searchQuery}"
                </Badge>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setSearchQuery("")}
                  disabled={searchLoading}
                >
                  Clear
                </Button>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Main Content */}
        {loading ? (
          <Card>
            <CardContent className="flex flex-col items-center justify-center py-12">
              <Loader2 className="h-8 w-8 animate-spin text-primary mb-4" />
              <h3 className="text-lg font-semibold mb-2">Loading Michigan Compiled Laws</h3>
              <p className="text-muted-foreground text-center">
                Please wait while we fetch the latest legal documents...
              </p>
            </CardContent>
          </Card>
        ) : (
          <>
            <MCLHierarchy
              chapters={mclData}
              searchQuery={searchQuery}
              onStatuteClick={handleStatuteClick}
              loading={searchLoading}
            />
            
            {/* Pagination - only show when not searching */}
            {!searchQuery.trim() && totalPages > 1 && (
              <Card className="mt-6">
                <CardContent className="p-4">
                  <div className="flex items-center justify-between">
                     <div className="text-sm text-muted-foreground">
                      Page {currentPage} of {totalPages} (10 chapters per page)
                    </div>
                    <Pagination>
                      <PaginationContent>
                        <PaginationItem>
                          <PaginationPrevious 
                            onClick={() => currentPage > 1 && loadPage(currentPage - 1)}
                            className={currentPage <= 1 ? "pointer-events-none opacity-50" : "cursor-pointer"}
                          />
                        </PaginationItem>
                        
                        {/* Page numbers */}
                        {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                          const pageNum = Math.max(1, Math.min(totalPages - 4, currentPage - 2)) + i;
                          if (pageNum > totalPages) return null;
                          
                          return (
                            <PaginationItem key={pageNum}>
                              <PaginationLink
                                onClick={() => loadPage(pageNum)}
                                isActive={pageNum === currentPage}
                                className="cursor-pointer"
                              >
                                {pageNum}
                              </PaginationLink>
                            </PaginationItem>
                          );
                        })}
                        
                        <PaginationItem>
                          <PaginationNext 
                            onClick={() => currentPage < totalPages && loadPage(currentPage + 1)}
                            className={currentPage >= totalPages ? "pointer-events-none opacity-50" : "cursor-pointer"}
                          />
                        </PaginationItem>
                      </PaginationContent>
                    </Pagination>
                  </div>
                </CardContent>
              </Card>
            )}
          </>
        )}

        {/* Statute Modal */}
        <StatuteModal
          statute={selectedStatute}
          open={isModalOpen}
          onOpenChange={setIsModalOpen}
        />
      </div>
    </div>
  );
}