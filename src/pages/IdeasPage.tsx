import { useState } from 'react';
import { Plus, Search, X, Lightbulb } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { IdeaCard } from '@/components/ideas/IdeaCard';
import { IdeaDetailDialog } from '@/components/ideas/IdeaDetailDialog';
import { SubmitIdeaDialog } from '@/components/ideas/SubmitIdeaDialog';
import { IdeasBoard } from '@/components/ideas/IdeasBoard';
import { useIdeas, type Idea, type FilterType, type SortType } from '@/hooks/useIdeas';
import { Skeleton } from '@/components/ui/skeleton';

export default function IdeasPage() {
  const [filter, setFilter] = useState<FilterType>('all');
  const [sort, setSort] = useState<SortType>('newest');
  const [search, setSearch] = useState('');
  const [submitDialogOpen, setSubmitDialogOpen] = useState(false);
  const [selectedIdea, setSelectedIdea] = useState<Idea | null>(null);
  const [detailDialogOpen, setDetailDialogOpen] = useState(false);

  const { data: ideas, isLoading } = useIdeas(filter, sort, search);

  const handleIdeaClick = (idea: Idea) => {
    setSelectedIdea(idea);
    setDetailDialogOpen(true);
  };

  return (
    <div className="flex-1 overflow-auto">
      <div className="w-full p-6">
        {/* Header */}
        <div className="flex items-center justify-between mb-6">
          {/* Left: Title */}
          <h1 className="text-2xl font-semibold">Ideas</h1>
          
          {/* Center: Filter tabs */}
          <Tabs value={filter} onValueChange={(v) => setFilter(v as FilterType)}>
            <TabsList>
              <TabsTrigger value="all">All Ideas</TabsTrigger>
              <TabsTrigger value="my_ideas">My Ideas</TabsTrigger>
              <TabsTrigger value="board">Board</TabsTrigger>
            </TabsList>
          </Tabs>
          
          {/* Right: Search + Sort + Submit button */}
          <div className="flex items-center gap-3">
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search ideas..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-[200px] pl-8 pr-8"
              />
              {search && (
                <Button
                  variant="ghost"
                  size="icon"
                  className="absolute right-0.5 top-1/2 -translate-y-1/2 h-7 w-7"
                  onClick={() => setSearch('')}
                >
                  <X className="h-3.5 w-3.5" />
                </Button>
              )}
            </div>
            {filter !== 'board' && (
              <Select value={sort} onValueChange={(v) => setSort(v as SortType)}>
                <SelectTrigger className="w-[130px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="newest">Newest</SelectItem>
                  <SelectItem value="oldest">Oldest</SelectItem>
                  <SelectItem value="most_voted">Most Voted</SelectItem>
                </SelectContent>
              </Select>
            )}
            <Button onClick={() => setSubmitDialogOpen(true)}>
              <Plus className="h-4 w-4 mr-2" />
              Submit Idea
            </Button>
          </div>
        </div>

        {/* Ideas Content */}
        {isLoading ? (
          <div className="space-y-3">
            <Skeleton className="h-32 w-full" />
            <Skeleton className="h-32 w-full" />
            <Skeleton className="h-32 w-full" />
          </div>
        ) : ideas?.length === 0 ? (
          <div className="text-center py-12">
            <Lightbulb className="h-12 w-12 mx-auto text-muted-foreground/50 mb-4" />
            <h3 className="font-medium mb-1">No ideas yet</h3>
            <p className="text-sm text-muted-foreground mb-4">
              Be the first to share an idea!
            </p>
            <Button onClick={() => setSubmitDialogOpen(true)}>
              <Plus className="h-4 w-4 mr-2" />
              Submit Idea
            </Button>
          </div>
        ) : filter === 'board' ? (
          <IdeasBoard ideas={ideas || []} onIdeaClick={handleIdeaClick} />
        ) : (
          <div className="space-y-3">
            {ideas?.map((idea) => (
              <IdeaCard
                key={idea.id}
                idea={idea}
                searchQuery={search}
                onClick={() => handleIdeaClick(idea)}
              />
            ))}
          </div>
        )}
      </div>

      <SubmitIdeaDialog
        open={submitDialogOpen}
        onOpenChange={setSubmitDialogOpen}
      />

      <IdeaDetailDialog
        idea={selectedIdea}
        open={detailDialogOpen}
        onOpenChange={(open) => {
          setDetailDialogOpen(open);
          if (!open) setSelectedIdea(null);
        }}
      />
    </div>
  );
}
