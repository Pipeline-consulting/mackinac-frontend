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
  /** Defaults to "Search document...". */
  placeholder?: string;
  onKeyDown?: (event: React.KeyboardEvent<HTMLInputElement>) => void;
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
  placeholder = 'Search document...',
  onKeyDown,
}: DocumentSearchProps) {
  return (
    <div className="flex items-center justify-between gap-4">
      <div className={`relative flex-1 ${searchQuery ? 'max-w-md' : ''}`}>
        <Search className="absolute left-2 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <Input
          ref={inputRef}
          type="text"
          placeholder={placeholder}
          aria-label={placeholder.replace(/\.{3}$/, '')}
          value={searchQuery}
          onChange={(e) => onSearchChange(e.target.value)}
          onKeyDown={onKeyDown}
          className="pl-8 pr-8 w-full h-9"
        />
        {searchQuery && (
          <Button
            variant="ghost"
            size="icon"
            className="absolute right-0 top-1/2 -translate-y-1/2 h-7 w-7"
            onClick={onClear}
            aria-label="Clear search"
          >
            <X className="h-3 w-3" />
          </Button>
        )}
      </div>
      
      {searchQuery && (
        <div className="flex items-center gap-2">
          <span className="text-sm text-muted-foreground whitespace-nowrap" aria-live="polite">
            {matchCount > 0 ? `${currentMatch + 1} of ${matchCount}` : 'No matches'}
          </span>
          <div className="flex items-center gap-1">
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8"
              onClick={onPrevious}
              disabled={matchCount === 0}
              aria-label="Previous match"
            >
              <ChevronUp className="h-4 w-4" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8"
              onClick={onNext}
              disabled={matchCount === 0}
              aria-label="Next match"
            >
              <ChevronDown className="h-4 w-4" />
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
