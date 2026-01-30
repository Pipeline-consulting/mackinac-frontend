import { Button } from "@/components/ui/button";
import { ChevronLeft, ChevronRight } from "lucide-react";

interface PaginationControlsProps {
  currentPage: number;
  totalPages: number;
  totalCount: number;
  itemsPerPage: number;
  onPageChange: (page: number) => void;
}

export function PaginationControls({
  currentPage,
  totalPages,
  totalCount,
  itemsPerPage,
  onPageChange
}: PaginationControlsProps) {
  const startIndex = (currentPage - 1) * itemsPerPage + 1;
  const endIndex = Math.min(currentPage * itemsPerPage, totalCount);
  
  if (totalPages === 0) return null;
  
  return (
    <div className="flex flex-col sm:flex-row justify-between items-center gap-4 mt-8">
      <div className="text-sm text-muted-foreground text-center sm:text-left">
        Showing {totalCount > 0 ? startIndex : 0} to {endIndex} of {totalCount} documents
      </div>
      
      <div className="flex items-center gap-2">
        <Button 
          variant="outline" 
          size="sm" 
          onClick={() => onPageChange(Math.max(1, currentPage - 1))} 
          disabled={currentPage === 1}
          className="h-9"
        >
          <ChevronLeft className="h-4 w-4" />
          <span className="hidden sm:inline ml-1">Previous</span>
        </Button>
        
        {/* Mobile: Simple page indicator */}
        <span className="sm:hidden text-sm text-muted-foreground px-2">
          {currentPage} / {totalPages}
        </span>
        
        {/* Desktop: Page numbers with ellipsis logic */}
        <div className="hidden sm:flex gap-2">
          {totalPages <= 5 ? (
            Array.from({ length: totalPages }, (_, i) => i + 1).map(pageNum => (
              <Button
                key={pageNum}
                variant={currentPage === pageNum ? "default" : "outline"}
                size="sm"
                onClick={() => onPageChange(pageNum)}
                className="h-9 w-9 p-0"
              >
                {pageNum}
              </Button>
            ))
          ) : (
            <>
              <Button 
                variant={currentPage === 1 ? "default" : "outline"} 
                size="sm" 
                onClick={() => onPageChange(1)}
                className="h-9 w-9 p-0"
              >
                1
              </Button>
              
              {currentPage > 3 && <span className="text-muted-foreground self-center">...</span>}
              
              {currentPage > 2 && (
                <Button 
                  variant="outline" 
                  size="sm" 
                  onClick={() => onPageChange(currentPage - 1)}
                  className="h-9 w-9 p-0"
                >
                  {currentPage - 1}
                </Button>
              )}
              
              {currentPage !== 1 && currentPage !== totalPages && (
                <Button variant="default" size="sm" className="h-9 w-9 p-0">
                  {currentPage}
                </Button>
              )}
              
              {currentPage < totalPages - 1 && (
                <Button 
                  variant="outline" 
                  size="sm" 
                  onClick={() => onPageChange(currentPage + 1)}
                  className="h-9 w-9 p-0"
                >
                  {currentPage + 1}
                </Button>
              )}
              
              {currentPage < totalPages - 2 && <span className="text-muted-foreground self-center">...</span>}
              
              <Button 
                variant={currentPage === totalPages ? "default" : "outline"} 
                size="sm" 
                onClick={() => onPageChange(totalPages)}
                className="h-9 w-9 p-0"
              >
                {totalPages}
              </Button>
            </>
          )}
        </div>
        
        <Button 
          variant="outline" 
          size="sm" 
          onClick={() => onPageChange(Math.min(totalPages, currentPage + 1))} 
          disabled={currentPage === totalPages}
          className="h-9"
        >
          <span className="hidden sm:inline mr-1">Next</span>
          <ChevronRight className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );
}
