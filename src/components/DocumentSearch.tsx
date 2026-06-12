import React from 'react';
import { Search, ChevronUp, ChevronDown, X } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';

interface DocumentSearchProps {
  searchQuery: string;
  onSearchChange: (query: string) => void;
  matchCount: number;
  currentMatch: number;
  onPrevious: () => void;
  onNext: () => void;
  onClear: () => void;
  inputRef?: React.RefObject<HTMLInputElement | null>;
}

export function DocumentSearch({
  searchQuery,
  onSearchChange,
  matchCount,
  currentMatch,
  onPrevious,
  onNext,
  onClear,
  inputRef,
}: DocumentSearchProps) {
  return (
    <div className="flex items-center justify-between gap-4">
      <div className={`relative flex-1 ${searchQuery ? 'max-w-md' : ''}`}>
        <Search className="absolute left-2 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <Input
          ref={inputRef}
          type="text"
          placeholder="Search document..."
          value={searchQuery}
          onChange={(e) => onSearchChange(e.target.value)}
          className="pl-8 pr-8 w-full h-9"
        />
        {searchQuery && (
          <Button
            variant="ghost"
            size="icon"
            className="absolute right-0 top-1/2 -translate-y-1/2 h-7 w-7"
            onClick={onClear}
          >
            <X className="h-3 w-3" />
          </Button>
        )}
      </div>
      
      {searchQuery && (
        <div className="flex items-center gap-2">
          <span className="text-sm text-muted-foreground whitespace-nowrap">
            {matchCount > 0 ? `${currentMatch + 1} of ${matchCount}` : 'No matches'}
          </span>
          <div className="flex items-center gap-1">
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8"
              onClick={onPrevious}
              disabled={matchCount === 0}
            >
              <ChevronUp className="h-4 w-4" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8"
              onClick={onNext}
              disabled={matchCount === 0}
            >
              <ChevronDown className="h-4 w-4" />
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
