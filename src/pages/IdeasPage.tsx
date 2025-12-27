import { useState } from 'react';
import { Plus, Lightbulb } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { IdeaCard } from '@/components/ideas/IdeaCard';
import { IdeaDetailDialog } from '@/components/ideas/IdeaDetailDialog';
import { SubmitIdeaDialog } from '@/components/ideas/SubmitIdeaDialog';
import { IdeasFilters } from '@/components/ideas/IdeasFilters';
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
      <div className={cn(
        "p-6",
        filter === 'board' ? "w-full" : "max-w-4xl mx-auto"
      )}>
        {/* Header */}
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-primary/10">
              <Lightbulb className="h-6 w-6 text-primary" />
            </div>
            <div>
              <h1 className="text-2xl font-semibold">Ideas</h1>
              <p className="text-sm text-muted-foreground">
                Share your ideas and vote on others
              </p>
            </div>
          </div>
          <Button onClick={() => setSubmitDialogOpen(true)}>
            <Plus className="h-4 w-4 mr-2" />
            Submit Idea
          </Button>
        </div>

        {/* Filters */}
        <div className="mb-6">
          <IdeasFilters
            filter={filter}
            sort={sort}
            search={search}
            onFilterChange={setFilter}
            onSortChange={setSort}
            onSearchChange={setSearch}
          />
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
