import { Button } from "@/components/ui/button";
import { ChevronLeft, ChevronRight } from "lucide-react";

interface PaginationControlsProps {
  currentPage: number;
  totalPages: number;
  totalCount: number;
  itemsPerPage: number;
  onPageChange: (page: number) => void;
  compact?: boolean;
}

export function PaginationControls({
  currentPage,
  totalPages,
  totalCount,
  itemsPerPage,
  onPageChange,
  compact = false,
}: PaginationControlsProps) {
  const startIndex = (currentPage - 1) * itemsPerPage + 1;
  const endIndex = Math.min(currentPage * itemsPerPage, totalCount);

  if (totalPages === 0) return null;

  if (compact) {
    return (
      <div className="flex items-center justify-between w-full gap-1">
        <Button
          variant="outline"
          size="sm"
          onClick={() => onPageChange(Math.max(1, currentPage - 1))}
          disabled={currentPage === 1}
          className="h-9 w-9 p-0 shrink-0"
        >
          <ChevronLeft className="h-4 w-4" />
        </Button>

        <div className="flex items-center gap-1 flex-1 justify-center overflow-hidden">
          {totalPages <= 5 ? (
            Array.from({ length: totalPages }, (_, i) => i + 1).map(pageNum => (
              <Button
                key={pageNum}
                variant={currentPage === pageNum ? "default" : "ghost"}
                size="sm"
                onClick={() => onPageChange(pageNum)}
                className="h-8 w-8 p-0 text-xs shrink-0"
              >
                {pageNum}
              </Button>
            ))
          ) : (
            <>
              <Button
                variant={currentPage === 1 ? "default" : "ghost"}
                size="sm"
                onClick={() => onPageChange(1)}
                className="h-8 w-8 p-0 text-xs shrink-0"
              >
                1
              </Button>
              {currentPage > 3 && <span className="text-muted-foreground text-xs px-0.5">...</span>}
              {currentPage > 2 && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => onPageChange(currentPage - 1)}
                  className="h-8 w-8 p-0 text-xs shrink-0"
                >
                  {currentPage - 1}
                </Button>
              )}
              {currentPage !== 1 && currentPage !== totalPages && (
                <Button variant="default" size="sm" className="h-8 w-8 p-0 text-xs shrink-0">
                  {currentPage}
                </Button>
              )}
              {currentPage < totalPages - 1 && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => onPageChange(currentPage + 1)}
                  className="h-8 w-8 p-0 text-xs shrink-0"
                >
                  {currentPage + 1}
                </Button>
              )}
              {currentPage < totalPages - 2 && <span className="text-muted-foreground text-xs px-0.5">...</span>}
              <Button
                variant={currentPage === totalPages ? "default" : "ghost"}
                size="sm"
                onClick={() => onPageChange(totalPages)}
                className="h-8 w-8 p-0 text-xs shrink-0"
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
          className="h-9 w-9 p-0 shrink-0"
        >
          <ChevronRight className="h-4 w-4" />
        </Button>
      </div>
    );
  }

  return (
    <div className="flex flex-row justify-between items-center gap-2">
      <div className="hidden sm:block text-sm text-muted-foreground whitespace-nowrap">
        Showing {totalCount > 0 ? startIndex : 0} to {endIndex} of {totalCount} documents
      </div>

      <div className="flex items-center gap-1.5 ml-auto">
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

        {/* Mobile: compact page indicator */}
        <span className="sm:hidden text-sm text-muted-foreground whitespace-nowrap px-1">
          {currentPage}/{totalPages}
        </span>

        {/* Desktop: Page numbers with ellipsis logic */}
        <div className="hidden sm:flex gap-1.5">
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
