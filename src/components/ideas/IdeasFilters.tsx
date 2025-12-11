import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import type { FilterType, SortType } from '@/hooks/useIdeas';

interface IdeasFiltersProps {
  filter: FilterType;
  sort: SortType;
  onFilterChange: (filter: FilterType) => void;
  onSortChange: (sort: SortType) => void;
}

export function IdeasFilters({ filter, sort, onFilterChange, onSortChange }: IdeasFiltersProps) {
  return (
    <div className="flex items-center justify-between gap-4">
      <Tabs value={filter} onValueChange={(v) => onFilterChange(v as FilterType)}>
        <TabsList>
          <TabsTrigger value="all">All Ideas</TabsTrigger>
          <TabsTrigger value="my_ideas">My Ideas</TabsTrigger>
          <TabsTrigger value="top_voted">Top Voted</TabsTrigger>
        </TabsList>
      </Tabs>

      <Select value={sort} onValueChange={(v) => onSortChange(v as SortType)}>
        <SelectTrigger className="w-[130px]">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="newest">Newest</SelectItem>
          <SelectItem value="oldest">Oldest</SelectItem>
          <SelectItem value="most_voted">Most Voted</SelectItem>
        </SelectContent>
      </Select>
    </div>
  );
}
