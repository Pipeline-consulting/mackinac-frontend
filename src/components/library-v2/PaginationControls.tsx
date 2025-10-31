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
      <div className="text-sm text-muted-foreground">
        Showing {totalCount > 0 ? startIndex : 0} to {endIndex} of {totalCount} documents
      </div>
      
      <div className="flex flex-wrap justify-center gap-2">
        <Button 
          variant="outline" 
          size="sm" 
          onClick={() => onPageChange(Math.max(1, currentPage - 1))} 
          disabled={currentPage === 1}
        >
          <ChevronLeft className="h-4 w-4 mr-1" />
          Previous
        </Button>
        
        {/* Page numbers with ellipsis logic */}
        {totalPages <= 5 ? (
          Array.from({ length: totalPages }, (_, i) => i + 1).map(pageNum => (
            <Button
              key={pageNum}
              variant={currentPage === pageNum ? "default" : "outline"}
              size="sm"
              onClick={() => onPageChange(pageNum)}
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
            >
              1
            </Button>
            
            {currentPage > 3 && <Button variant="outline" size="sm" disabled>...</Button>}
            
            {currentPage > 2 && (
              <Button variant="outline" size="sm" onClick={() => onPageChange(currentPage - 1)}>
                {currentPage - 1}
              </Button>
            )}
            
            {currentPage !== 1 && currentPage !== totalPages && (
              <Button variant="default" size="sm">
                {currentPage}
              </Button>
            )}
            
            {currentPage < totalPages - 1 && (
              <Button variant="outline" size="sm" onClick={() => onPageChange(currentPage + 1)}>
                {currentPage + 1}
              </Button>
            )}
            
            {currentPage < totalPages - 2 && <Button variant="outline" size="sm" disabled>...</Button>}
            
            <Button 
              variant={currentPage === totalPages ? "default" : "outline"} 
              size="sm" 
              onClick={() => onPageChange(totalPages)}
            >
              {totalPages}
            </Button>
          </>
        )}
        
        <Button 
          variant="outline" 
          size="sm" 
          onClick={() => onPageChange(Math.min(totalPages, currentPage + 1))} 
          disabled={currentPage === totalPages}
        >
          Next
          <ChevronRight className="h-4 w-4 ml-1" />
        </Button>
      </div>
    </div>
  );
}
